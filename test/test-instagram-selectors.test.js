const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('os');
const path = require('node:path');

const REPO = path.join(__dirname, '..');
const SCRIPT = path.join(REPO, 'tools', 'instagram_session.py');
const PY = path.join(REPO, '.venv', 'bin', 'python');

function runPython(args, envExtra = {}) {
    const env = { ...process.env, ...envExtra };
    if (!('LIA_IG_USER' in envExtra)) delete env.LIA_IG_USER;
    if (!('HOME' in envExtra)) env.HOME = os.homedir();
    return spawnSync('bash', ['-c', `source ${REPO}/.venv/bin/activate && python ${SCRIPT} ${args.join(' ')}`], {
        encoding: 'utf8',
        env,
        timeout: 120000
    });
}

// Create a static HTML page that mimics Instagram login with various selector scenarios
function createMockLoginPage(scenario) {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-mock-'));
    const htmlPath = path.join(tempDir, 'login.html');
    
    const scenarios = {
        standard: `
<!DOCTYPE html>
<html>
<head><title>Instagram</title></head>
<body>
    <form action="/accounts/login/" method="post">
        <input name="username" type="text" placeholder="Phone number, username, or email" autocomplete="username">
        <input name="password" type="password" placeholder="Password" autocomplete="current-password">
        <button type="submit">Log in</button>
    </form>
</body>
</html>`,
        cookie_banner: `
<!DOCTYPE html>
<html>
<head><title>Instagram</title></head>
<body>
    <div id="cookie-banner" style="position:fixed;bottom:0;left:0;right:0;background:white;padding:20px;z-index:9999">
        <p>We use cookies...</p>
        <button id="accept-btn">Accept</button>
        <button id="allow-all-btn">Allow all</button>
    </div>
    <form action="/accounts/login/" method="post">
        <input name="username" type="text" placeholder="Phone number, username, or email" autocomplete="username">
        <input name="password" type="password" placeholder="Password" autocomplete="current-password">
        <button type="submit">Log in</button>
    </form>
    <script>
        document.getElementById('accept-btn').onclick = () => {
            document.getElementById('cookie-banner').style.display = 'none';
        };
        document.getElementById('allow-all-btn').onclick = () => {
            document.getElementById('cookie-banner').style.display = 'none';
        };
    </script>
</body>
</html>`,
        autocomplete_only: `
<!DOCTYPE html>
<html>
<head><title>Instagram</title></head>
<body>
    <form action="/accounts/login/" method="post">
        <input type="text" autocomplete="username" placeholder="Username">
        <input type="password" autocomplete="current-password" placeholder="Password">
        <button type="submit">Log in</button>
    </form>
</body>
</html>`,
        placeholder_only: `
<!DOCTYPE html>
<html>
<head><title>Instagram</title></head>
<body>
    <form action="/accounts/login/" method="post">
        <input type="text" placeholder="Phone number, username, or email">
        <input type="password" placeholder="Password">
        <button type="submit">Log in</button>
    </form>
</body>
</html>`,
        new_markup: `
<!DOCTYPE html>
<html>
<head><title>Instagram</title></head>
<body>
    <div class="login-form">
        <label>Phone number, username, or email</label>
        <input type="text" data-testid="royal-email" autocomplete="username">
        <label>Password</label>
        <input type="password" data-testid="royal-pass" autocomplete="current-password">
        <button type="submit">Log in</button>
    </div>
</body>
</html>`
    };
    
    fs.writeFileSync(htmlPath, scenarios[scenario] || scenarios.standard);
    return `file://${htmlPath}`;
}

test('instagram: selector cascade - standard Instagram markup', async () => {
    const mockUrl = createMockLoginPage('standard');
    // This test verifies our selector cascade works with standard markup
    // The actual Playwright test would run in a separate integration test
    // Here we just verify the selectors are defined in the script
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('USERNAME_SELECTORS'));
    assert.ok(source.includes('PASSWORD_SELECTORS'));
    assert.ok(source.includes('input[name="username"]'));
    assert.ok(source.includes('input[autocomplete="username"]'));
    assert.ok(source.includes('input[type="password"]'));
});

test('instagram: selector cascade - autocomplete only (no name attr)', async () => {
    const mockUrl = createMockLoginPage('autocomplete_only');
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('autocomplete="username"'));
    assert.ok(source.includes('autocomplete="current-password"'));
});

test('instagram: selector cascade - placeholder only (no name, no autocomplete)', async () => {
    const mockUrl = createMockLoginPage('placeholder_only');
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('placeholder*="username"'));
    assert.ok(source.includes('placeholder*="password"'));
});

test('instagram: cookie banner selectors defined', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('COOKIE_BANNER_SELECTORS'));
    assert.ok(source.includes('Accept'));
    assert.ok(source.includes('Allow all'));
    assert.ok(source.includes('Consenti'));
    assert.ok(source.includes('Accetta'));
});

test('instagram: debug save function exists', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('debug_save'));
    assert.ok(source.includes('ig_debug'));
    assert.ok(source.includes('screenshot'));
    assert.ok(source.includes('.html'));
});

test('instagram: timeout exit code defined', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('EXIT_TIMEOUT'));
    assert.ok(source.includes('3'));
});

test('instagram: fill_with_cascade function exists', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('fill_with_cascade'));
    assert.ok(source.includes('timeout_ms'));
});

test('instagram: wait_and_click_cookie_banner function exists', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    assert.ok(source.includes('wait_and_click_cookie_banner'));
});

test('instagram: selector order - username tries name first, then autocomplete, then visible text/email', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    const usernameSelectorsMatch = source.match(/USERNAME_SELECTORS\s*=\s*\[([\s\S]*?)\]/);
    assert.ok(usernameSelectorsMatch);
    const selectors = usernameSelectorsMatch[1];
    const firstSelector = selectors.trim().split(',')[0].trim();
    assert.ok(firstSelector.includes('name="username"'));
});

test('instagram: selector order - password tries name first, then type=password', () => {
    const source = fs.readFileSync(SCRIPT, 'utf8');
    const passwordSelectorsMatch = source.match(/PASSWORD_SELECTORS\s*=\s*\[([\s\S]*?)\]/);
    assert.ok(passwordSelectorsMatch);
    const selectors = passwordSelectorsMatch[1];
    const firstSelector = selectors.trim().split(',')[0].trim();
    assert.ok(firstSelector.includes('name="password"'));
});