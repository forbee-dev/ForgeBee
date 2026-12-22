#!/usr/bin/env node
/**
 * Scenario: stack families without a ForgeBee specialist, plus the primary object.
 * Expected: Angular beats express; JVM, Go, Rust, Ruby, and .NET get their own keys and
 * project_type; primary.specialist is true only for WordPress and Next.js.
 */

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const FORGEBEE_ROOT = process.env.FORGEBEE_ROOT || path.resolve(__dirname, '../..');
const TMPDIR = process.env.TMPDIR || os.tmpdir();
const BASE = fs.mkdtempSync(path.join(TMPDIR, 'stack-families-'));
const detectScript = path.join(FORGEBEE_ROOT, 'skills/project-router/scripts/detect_project.js');

const POM_SPRING = `<project>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.3.0</version>
  </parent>
  <artifactId>orders</artifactId>
</project>
`;

const GRADLE_KOTLIN_SPRING = `plugins {
  id("org.springframework.boot") version "3.3.0"
  kotlin("jvm") version "2.0.0"
}
`;

const rows = [
  {
    name: 'angular-ssr',
    files: {
      'package.json': JSON.stringify({ dependencies: { '@angular/core': '^19.0.0', '@angular/ssr': '^19.0.0', express: '^4.21.0' } }),
    },
    expect: { 'node.framework': 'angular', project_type: 'javascript', 'primary.framework': 'angular', 'primary.specialist': false },
  },
  {
    name: 'maven-spring-boot',
    files: { 'pom.xml': POM_SPRING },
    expect: {
      'jvm.detected': true, 'jvm.build': 'maven', 'jvm.language': 'java', 'jvm.framework': 'spring-boot',
      project_type: 'jvm', 'primary.framework': 'spring-boot', 'primary.specialist': false,
    },
  },
  {
    name: 'maven-kotlin',
    files: { 'pom.xml': '<project>\n  <artifactId>orders</artifactId>\n  <dependencies><dependency><artifactId>kotlin-stdlib</artifactId></dependency></dependencies>\n</project>\n' },
    expect: { 'jvm.build': 'maven', 'jvm.language': 'kotlin' },
  },
  {
    name: 'gradle-kotlin-spring-boot',
    files: { 'build.gradle.kts': GRADLE_KOTLIN_SPRING },
    expect: {
      'jvm.detected': true, 'jvm.build': 'gradle', 'jvm.language': 'kotlin', 'jvm.framework': 'spring-boot',
      project_type: 'jvm', 'primary.framework': 'spring-boot', 'primary.specialist': false,
    },
  },
  {
    name: 'go',
    files: { 'go.mod': 'module example.com/orders\n\ngo 1.23\n' },
    expect: { 'go.detected': true, project_type: 'go', 'primary.framework': 'go', 'primary.specialist': false },
  },
  {
    name: 'rust',
    files: { 'Cargo.toml': '[package]\nname = "orders"\nversion = "0.1.0"\n' },
    expect: { 'rust.detected': true, project_type: 'rust', 'primary.framework': 'rust', 'primary.specialist': false },
  },
  {
    name: 'rails',
    // jsbundling-rails adds a package.json; Ruby must still win over bare Node.
    files: {
      Gemfile: 'source "https://rubygems.org"\n\ngem "rails", "~> 8.0"\ngem "pg"\n',
      'package.json': JSON.stringify({ devDependencies: { esbuild: '^0.24.0' } }),
    },
    expect: { 'ruby.detected': true, 'ruby.framework': 'rails', project_type: 'ruby', 'primary.framework': 'rails', 'primary.specialist': false },
  },
  {
    name: 'aspnet-core',
    files: { 'src/Orders.Api/Orders.Api.csproj': '<Project Sdk="Microsoft.NET.Sdk.Web">\n</Project>\n' },
    expect: { 'dotnet.detected': true, 'dotnet.framework': 'aspnet-core', project_type: 'dotnet', 'primary.framework': 'aspnet-core', 'primary.specialist': false },
  },
  {
    name: 'nextjs',
    files: { 'package.json': JSON.stringify({ dependencies: { next: '^15.0.0', react: '^19.0.0' } }) },
    expect: { 'node.framework': 'nextjs', project_type: 'nextjs', 'primary.framework': 'nextjs', 'primary.specialist': true },
  },
];

const getPath = (obj, p) => p.split('.').reduce((cur, k) => (cur == null ? undefined : cur[k]), obj);

const failures = [];
for (const row of rows) {
  const dir = path.join(BASE, row.name);
  for (const [file, content] of Object.entries(row.files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }

  let output;
  try {
    output = JSON.parse(execSync(`node "${detectScript}" "${dir}"`, { encoding: 'utf8', env: { ...process.env, HOME: path.join(TMPDIR, 'home'), CLAUDE_PROJECT_DIR: dir } }));
  } catch (e) {
    failures.push(`${row.name}: detect_project.js failed — ${e.message}`);
    continue;
  }

  for (const [key, expected] of Object.entries(row.expect)) {
    const actual = getPath(output, key);
    if (actual !== expected) failures.push(`${row.name}: ${key} expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

fs.rmSync(BASE, { recursive: true, force: true });

if (failures.length) {
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(1);
}
console.log(`All assertions passed (${rows.length} rows)`);
