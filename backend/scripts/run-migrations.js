#!/usr/bin/env node
// Run this after adding SUPABASE_DB_PASSWORD to .env.local
// Usage: node scripts/run-migrations.js

require('dotenv').config({ path: '.env.local' })
const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

const PROJECT_REF = 'pewkldpqytddnorqkpku'
const DB_PASSWORD = process.env.SUPABASE_DB_PASSWORD

if (!DB_PASSWORD) {
  console.error('\n❌ SUPABASE_DB_PASSWORD is not set in .env.local')
  console.error('\nTo get your password:')
  console.error('  1. Go to https://supabase.com/dashboard/project/pewkldpqytddnorqkpku/settings/database')
  console.error('  2. Find "Database password" — click Reset if needed')
  console.error('  3. Add to .env.local:  SUPABASE_DB_PASSWORD=your-password-here')
  console.error('  4. Run:  node scripts/run-migrations.js\n')
  process.exit(1)
}

const connectionString = `postgresql://postgres.${PROJECT_REF}:${encodeURIComponent(DB_PASSWORD)}@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`

const MIGRATION_DIR = path.join(__dirname, '..', 'supabase', 'migrations')
const MIGRATIONS = [
  '001_schema.sql',
  '002_rls_policies.sql',
  '003_functions_triggers.sql',
  '004_cron_jobs.sql',
]

async function splitStatements(sql) {
  // Split on semicolons that are NOT inside string literals or $$ blocks
  const statements = []
  let current = ''
  let inDollarBlock = false
  let dollarTag = ''
  let i = 0

  while (i < sql.length) {
    // Check for $$ or $tag$ blocks
    if (!inDollarBlock) {
      const dollarMatch = sql.slice(i).match(/^(\$[^$]*\$)/)
      if (dollarMatch) {
        inDollarBlock = true
        dollarTag = dollarMatch[1]
        current += dollarTag
        i += dollarTag.length
        continue
      }
    } else {
      if (sql.slice(i).startsWith(dollarTag)) {
        inDollarBlock = false
        current += dollarTag
        i += dollarTag.length
        continue
      }
    }

    const ch = sql[i]
    if (ch === ';' && !inDollarBlock) {
      const stmt = current.trim()
      if (stmt) statements.push(stmt)
      current = ''
    } else {
      current += ch
    }
    i++
  }
  const last = current.trim()
  if (last) statements.push(last)
  return statements.filter(s => s.length > 5 && !s.match(/^--/))
}

async function runMigrations() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })

  console.log('\n🔗 Connecting to Supabase PostgreSQL...')
  try {
    await client.connect()
    console.log('✅ Connected!\n')
  } catch (e) {
    console.error('❌ Connection failed:', e.message)
    console.error('\nTry the session pooler port instead. Check Supabase Dashboard → Settings → Database → Session mode')
    process.exit(1)
  }

  let totalRan = 0
  let totalFailed = 0

  for (const migrationFile of MIGRATIONS) {
    const filePath = path.join(MIGRATION_DIR, migrationFile)
    if (!fs.existsSync(filePath)) {
      console.warn(`⚠️  Not found: ${migrationFile}, skipping`)
      continue
    }

    console.log(`\n── Running ${migrationFile} ──────────────────`)
    const sql = fs.readFileSync(filePath, 'utf-8')
      .split('\n')
      .filter(line => !line.trim().startsWith('--'))
      .join('\n')

    const statements = await splitStatements(sql)
    console.log(`   ${statements.length} statements found`)

    for (let idx = 0; idx < statements.length; idx++) {
      const stmt = statements[idx]
      const preview = stmt.replace(/\s+/g, ' ').slice(0, 80)
      try {
        await client.query(stmt)
        totalRan++
        process.stdout.write('.')
      } catch (e) {
        // Ignore "already exists" errors — idempotent re-runs
        if (
          e.code === '42P07' || // duplicate_table
          e.code === '42710' || // duplicate_object (index/extension)
          e.code === '42723' || // duplicate_function
          e.code === '23505' || // unique_violation (seed data)
          (e.message && e.message.includes('already exists'))
        ) {
          process.stdout.write('·')
        } else {
          console.error(`\n❌ Statement ${idx + 1} failed:`)
          console.error(`   SQL: ${preview}...`)
          console.error(`   Error: ${e.message}`)
          totalFailed++
        }
      }
    }
    console.log(`\n   ✅ ${migrationFile} done`)
  }

  console.log('\n══════════════════════════════════════')
  console.log(`  Statements run: ${totalRan}`)
  console.log(`  Failures:       ${totalFailed}`)
  console.log('══════════════════════════════════════\n')

  await client.end()
  return totalFailed
}

async function runSeedData(client) {
  const seedSql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'seed.sql'), 'utf-8')
  console.log('\n── Inserting seed data ─────────────────')
  const statements = await splitStatements(seedSql)
  for (const stmt of statements) {
    try {
      await client.query(stmt)
      process.stdout.write('.')
    } catch (e) {
      if (e.code === '23505' || e.message.includes('already exists')) {
        process.stdout.write('·')
      } else {
        console.error('\n⚠️  Seed error:', e.message.slice(0, 100))
      }
    }
  }
  console.log('\n   ✅ Seed data inserted')
}

runMigrations().then(async (failures) => {
  if (failures === 0) {
    // Also run seed data if it exists
    const seedPath = path.join(__dirname, '..', 'supabase', 'seed.sql')
    if (fs.existsSync(seedPath)) {
      const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
      await client.connect()
      await runSeedData(client)
      await client.end()
    }
    console.log('🎉 All done! Tables created, seed data inserted.')
    console.log('   Now run: npm run dev\n')
  } else {
    console.log('⚠️  Completed with some failures — check output above.')
  }
}).catch(e => {
  console.error('Fatal:', e.message)
  process.exit(1)
})
