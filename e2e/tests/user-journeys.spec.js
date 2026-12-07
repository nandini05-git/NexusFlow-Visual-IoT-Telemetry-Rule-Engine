import { test, expect } from '@playwright/test';

const uniqueEmail = (prefix) =>
  `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@nexusflow.io`;

async function registerUserViaUI(page, name, email, password = 'Password123!') {
  await page.goto('/register');
  await page.getByLabel('Full Name').fill(name);
  await page.getByLabel('Email Address').fill(email);
  await page.locator('#password').fill(password);
  await page.locator('#confirmPassword').fill(password);

  const registerPromise = page.waitForResponse(
    (res) => res.url().includes('/api/auth/register') && res.request().method() === 'POST'
  );
  await page.getByRole('button', { name: /Register & Open Canvas/i }).click();
  const res = await registerPromise;
  expect(res.status()).toBe(201);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Backend Online')).toBeVisible();
}

async function dismissCanvasHintIfPresent(page) {
  const gotItBtn = page.getByRole('button', { name: 'Got it' });
  if (await gotItBtn.isVisible().catch(() => false)) {
    await gotItBtn.click();
  }
}

test.describe('NexusFlow End-to-End User Journeys', () => {
  test('1. Landing page loads, and the Login and Get Started buttons navigate correctly', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Build IoT Telemetry Rules/i })).toBeVisible();

    // Navigate via Get Started CTA -> /register
    await page.getByRole('link', { name: /Get Started Free/i }).click();
    await expect(page).toHaveURL(/\/register$/);
    await expect(page.getByRole('heading', { name: /Create Engineer Account/i })).toBeVisible();

    // Return to Landing and navigate via Login -> /login
    await page.goto('/');
    await page.getByRole('link', { name: /Sign In to Dashboard/i }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: /Welcome Back/i })).toBeVisible();
  });

  test('2. Register with validation errors, then a successful registration reaching /dashboard', async ({
    page,
  }) => {
    await page.goto('/register');

    // Submit empty form to trigger inline validation errors
    await page.getByRole('button', { name: /Register & Open Canvas/i }).click();
    await expect(page.getByText('Full name is required')).toBeVisible();
    await expect(page.getByText('Email address is required')).toBeVisible();
    await expect(page.getByText('Password is required')).toBeVisible();

    // Fill short password to trigger length validation
    const email = uniqueEmail('e2e_reg');
    await page.getByLabel('Full Name').fill('E2E Test Engineer');
    await page.getByLabel('Email Address').fill(email);
    await page.locator('#password').fill('short');
    await page.locator('#confirmPassword').fill('mismatch');
    await page.getByRole('button', { name: /Register & Open Canvas/i }).click();
    await expect(page.getByText('Password must be at least 8 characters long')).toBeVisible();
    await expect(page.getByText('Passwords do not match')).toBeVisible();

    // Fix inputs and complete registration -> /dashboard
    await page.locator('#password').fill('StrongPass123!');
    await page.locator('#confirmPassword').fill('StrongPass123!');

    const regResponse = page.waitForResponse(
      (res) => res.url().includes('/api/auth/register') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Register & Open Canvas/i }).click();
    const res = await regResponse;
    expect(res.status()).toBe(201);

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.locator('.nexus-canvas-container')).toBeVisible();
    await expect(page.getByText('E2E Test Engineer')).toBeVisible();
  });

  test('3. Login with wrong password shows error; correct password works; logout clears access and /dashboard redirects to /login', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_auth');
    const password = 'ValidPassword123!';
    await registerUserViaUI(page, 'Auth Journey User', email, password);

    // Log out first
    await page.getByRole('button', { name: /logout/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Wrong password attempt
    await page.locator('#email').fill(email);
    await page.locator('#password').fill('WrongPassword999!');
    const badLogin = page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /sign in to workspace/i }).click();
    const badRes = await badLogin;
    expect(badRes.status()).toBe(401);
    await expect(page.getByRole('alert')).toContainText(/Invalid email or password/i);

    // Correct password attempt
    await page.locator('#password').fill(password);
    const goodLogin = page.waitForResponse(
      (res) => res.url().includes('/api/auth/login') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /sign in to workspace/i }).click();
    const goodRes = await goodLogin;
    expect(goodRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/dashboard$/);

    // Logout clears token & access; visiting /dashboard redirects to /login
    await page.getByRole('button', { name: /logout/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    const tokenAfterLogout = await page.evaluate(() => localStorage.getItem('nexusflow_token'));
    expect(tokenAfterLogout).toBeNull();

    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('4. Load the turbine template, run Compile Check successfully, then create a cycle and confirm a readable error', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_compile');
    await registerUserViaUI(page, 'Compiler Tester', email);
    await dismissCanvasHintIfPresent(page);

    // Load Turbine Overheat Sentinel template
    await page.locator('select[aria-label="Load rule template"]').selectOption('template-turbine-overheat');
    await expect(page.locator('[data-id="src-temp-1"]')).toBeVisible();
    await expect(page.locator('[data-id="act-sms-1"]')).toBeVisible();

    // Run Compile Check -> expect success modal
    const compileReq = page.waitForResponse(
      (res) => res.url().includes('/api/graphs/compile') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Compile Check/i }).click();
    const compileRes = await compileReq;
    expect(compileRes.status()).toBe(200);

    await expect(page.getByRole('heading', { name: /RxJS Logic Compiler: Success/i })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('heading', { name: /RxJS Logic Compiler: Success/i })).toBeHidden();

    // Arrange nodes cleanly via Auto-Layout so handles have plenty of clearance, then connect math-thresh-1 -> math-ma-1
    await page.locator('button.btn-layout').click();
    const sourceHandle = page.locator('[data-id="math-thresh-1"] .react-flow__handle-right');
    const targetHandle = page.locator('[data-id="math-ma-1"] .react-flow__handle-left');
    await expect(sourceHandle).toBeVisible();
    await expect(targetHandle).toBeVisible();
    await sourceHandle.dragTo(targetHandle);

    await expect(page.locator('.react-flow__edge')).toHaveCount(4);

    // Verify readable cycle error in Problems panel & on Compile Check
    await page.locator('.problems-header').click();
    await expect(page.locator('.problems-list')).toContainText(/Circular dependency detected/i);

    await page.getByRole('button', { name: /Compile Check/i }).click();
    await expect(page.locator('.canvas-toast-banner.error')).toContainText(
      /Validation Failed:.*Circular dependency detected/i
    );
  });

  test('5. Save a graph, reload the page, load it again, and confirm nodes, edges and config persist', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_persist');
    await registerUserViaUI(page, 'Persistence Tester', email);
    await dismissCanvasHintIfPresent(page);

    // Load template & customize graph name + threshold limit
    await page.locator('select[aria-label="Load rule template"]').selectOption('template-turbine-overheat');
    await expect(page.locator('[data-id="math-thresh-1"]')).toBeVisible();

    const customName = `E2E Persisted Rule ${Date.now()}`;
    await page.locator('input[aria-label="Graph or Rule Name"]').fill(customName);

    const limitInput = page.locator('[data-id="math-thresh-1"] input[aria-label="Limit Value"]');
    await limitInput.fill('91');

    const saveReq = page.waitForResponse(
      (res) => res.url().includes('/api/graphs') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Save to Server/i }).click();
    const saveRes = await saveReq;
    expect(saveRes.status()).toBe(201);
    const savedBody = await saveRes.json();
    const savedGraphId = savedBody.data._id;

    // Reload page completely
    await page.reload();
    await expect(page).toHaveURL(/\/dashboard$/);
    await dismissCanvasHintIfPresent(page);

    // Wait for saved graphs dropdown to populate with the newly saved graph ID
    const graphSelect = page.locator('select[aria-label="Load saved rule graph"]');
    await expect(graphSelect.locator(`option[value="${savedGraphId}"]`)).toBeAttached();

    const loadReq = page.waitForResponse(
      (res) => res.url().includes(`/api/graphs/${savedGraphId}`) && res.request().method() === 'GET'
    );
    await graphSelect.selectOption(savedGraphId);
    const loadRes = await loadReq;
    expect(loadRes.status()).toBe(200);

    // Confirm nodes, edges, and modified threshold config persisted
    await expect(page.locator('input[aria-label="Graph or Rule Name"]')).toHaveValue(customName);
    await expect(page.locator('.react-flow__node')).toHaveCount(4);
    await expect(page.locator('.react-flow__edge')).toHaveCount(3);
    await expect(
      page.locator('[data-id="math-thresh-1"] input[aria-label="Limit Value"]')
    ).toHaveValue('91');
  });

  test('6. Activate the graph, use the dashboard Simulate Sensor button, and confirm live telemetry updates and an alert appears', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_sim');
    await registerUserViaUI(page, 'Simulator Tester', email);
    await dismissCanvasHintIfPresent(page);

    // Load default 3-node canvas or template (default has threshold > 80°C on turbine-01, fires fast!)
    const graphName = `E2E Live Alert Rule ${Date.now()}`;
    await page.locator('input[aria-label="Graph or Rule Name"]').fill(graphName);

    const saveReq = page.waitForResponse(
      (res) => res.url().includes('/api/graphs') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Save to Server/i }).click();
    const saveRes = await saveReq;
    expect(saveRes.status()).toBe(201);
    const savedId = (await saveRes.json()).data._id;

    // Activate rule graph
    const activateReq = page.waitForResponse(
      (res) => res.url().includes(`/api/graphs/${savedId}/activate`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^Activate$/i }).click();
    const actRes = await activateReq;
    expect(actRes.status()).toBe(200);
    await expect(page.locator('.toolbar-status-badge')).toContainText('Active');

    // Trigger built-in server-side Simulate Sensor button
    const simReq = page.waitForResponse(
      (res) => res.url().includes('/api/simulate/start') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Simulate Sensor/i }).click();
    const simRes = await simReq;
    expect(simRes.status()).toBe(200);
    await expect(page.getByRole('button', { name: /Stop Sim/i })).toBeVisible();

    // Open Telemetry drawer and verify code-split live Recharts chart & stats update via WebSocket
    await page.getByRole('button', { name: /Telemetry/i }).click();
    await expect(page.locator('.telemetry-drawer-day3')).toBeVisible();
    await expect(page.locator('[data-testid="ws-connection-badge"]')).toContainText(/WebSocket Live/i);
    await expect(page.locator('[data-testid="live-telemetry-chart"] .recharts-surface')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('[data-testid="stat-latest"]')).not.toHaveText('—');
    await expect(page.locator('[data-testid="stat-avg"]')).not.toHaveText('—');

    // Verify Pause / Resume control on Live Chart
    const pauseBtn = page.locator('[data-testid="live-chart-pause-btn"]');
    await pauseBtn.click();
    await expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');
    await pauseBtn.click();
    await expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');

    // Open Alerts drawer and confirm a triggered AlertEvent appears
    await page.getByRole('button', { name: /Alerts/i }).click();
    await expect(page.locator('.alerts-drawer-day2')).toBeVisible();
    await expect(page.locator('.alert-item-card', { hasText: graphName }).first()).toBeVisible({
      timeout: 15_000,
    });

    // Close Alerts drawer, clean up simulation, and deactivate rule
    await page.getByRole('button', { name: 'Close alerts drawer' }).click();
    await page.getByRole('button', { name: /Stop Sim/i }).click();
    await expect(page.getByRole('button', { name: /Simulate Sensor/i })).toBeVisible();
    await page.getByRole('button', { name: /^Deactivate$/i }).click();
  });

  test('7. Confirm the active edge gets the glow class and stops when the graph is deactivated', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_glow');
    await registerUserViaUI(page, 'Glow Tester', email);
    await dismissCanvasHintIfPresent(page);

    const graphName = `E2E Glow Rule ${Date.now()}`;
    await page.locator('input[aria-label="Graph or Rule Name"]').fill(graphName);

    const saveReq = page.waitForResponse(
      (res) => res.url().includes('/api/graphs') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Save to Server/i }).click();
    const savedId = (await (await saveReq).json()).data._id;

    // Activate rule and ensure WebSocket subscription syncs
    const activateReq = page.waitForResponse(
      (res) => res.url().includes(`/api/graphs/${savedId}/activate`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^Activate$/i }).click();
    expect((await activateReq).status()).toBe(200);
    await expect(page.locator('.toolbar-status-badge')).toContainText('Active');

    // Verify no glow edge active prior to streaming
    await expect(page.locator('.glow-edge-hot')).toHaveCount(0);

    // Start Simulate Sensor to emit readings into telemetryBus -> activityTracker -> WS -> GlowEdge
    await page.getByRole('button', { name: /Simulate Sensor/i }).click();
    await expect(page.locator('.glow-edge-hot').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.glow-edge-animated').first()).toBeVisible({ timeout: 15_000 });

    // Stop simulation and deactivate graph -> glow class disappears immediately
    await page.getByRole('button', { name: /Stop Sim/i }).click();
    const deactReq = page.waitForResponse(
      (res) =>
        res.url().includes(`/api/graphs/${savedId}/deactivate`) && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /^Deactivate$/i }).click();
    expect((await deactReq).status()).toBe(200);

    await expect(page.locator('.toolbar-status-badge')).toContainText('Draft');
    await expect(page.locator('.glow-edge-hot')).toHaveCount(0);
    await expect(page.locator('.glow-edge-animated')).toHaveCount(0);
  });

  test('8. A webhook node with a blocked URL (http://169.254.169.254) shows a clear validation error', async ({
    page,
  }) => {
    const email = uniqueEmail('e2e_ssrf');
    await registerUserViaUI(page, 'SSRF Tester', email);
    await dismissCanvasHintIfPresent(page);

    const actionNode = page.locator('[data-id="action-1"]');
    await expect(actionNode).toBeVisible();

    // Switch action dispatcher to webhook
    await actionNode.locator('select[aria-label="Action Dispatcher"]').selectOption('webhook');
    const urlInput = actionNode.locator('input[aria-label="Webhook URL"]');
    await urlInput.fill('http://169.254.169.254/latest/meta-data/');

    // Verify clear SSRF validation error on the node and in Problems panel
    await expect(actionNode.locator('.node-error-callout')).toContainText(/SSRF protection|blocked/i);
    await page.locator('.problems-header').click();
    await expect(page.locator('.problems-list')).toContainText(/169\.254\.169\.254.*SSRF/i);
  });

  test("9. One user cannot see another user's graphs or alerts", async ({ page }) => {
    const userAEmail = uniqueEmail('e2e_usera');
    const userBEmail = uniqueEmail('e2e_userb');
    const privateGraphName = `UserA Private Pipeline ${Date.now()}`;

    // User A registers, saves a graph, activates it, and triggers an alert
    await registerUserViaUI(page, 'User Alpha', userAEmail);
    await dismissCanvasHintIfPresent(page);

    await page.locator('input[aria-label="Graph or Rule Name"]').fill(privateGraphName);
    const saveReq = page.waitForResponse(
      (res) => res.url().includes('/api/graphs') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: /Save to Server/i }).click();
    const savedId = (await (await saveReq).json()).data._id;

    // Activate & simulate 1 reading via API so User A has an alert
    await page.getByRole('button', { name: /^Activate$/i }).click();
    await expect(page.locator('.toolbar-status-badge')).toContainText('Active');
    await page.getByRole('button', { name: /Simulate Sensor/i }).click();
    await page.getByRole('button', { name: /Alerts/i }).click();
    await expect(page.locator('.alert-item-card', { hasText: privateGraphName }).first()).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: 'Close alerts drawer' }).click();
    await page.getByRole('button', { name: /Stop Sim/i }).click();
    await page.getByRole('button', { name: /^Deactivate$/i }).click();

    // Log out User A
    await page.getByRole('button', { name: /logout/i }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Register User B and inspect graphs + alerts
    await registerUserViaUI(page, 'User Beta', userBEmail);
    await dismissCanvasHintIfPresent(page);

    const graphSelect = page.locator('select[aria-label="Load saved rule graph"]');
    await expect(graphSelect.locator(`option[value="${savedId}"]`)).toHaveCount(0);
    await expect(graphSelect).not.toContainText(privateGraphName);

    // Open My Graphs drawer and verify User A's graph is not visible
    await page.getByRole('button', { name: /My Graphs/i }).click();
    await expect(page.locator('.graphs-drawer-day2')).toBeVisible();
    await expect(page.locator('.graphs-drawer-day2')).not.toContainText(privateGraphName);

    // Open Alerts drawer and verify User A's alert is not visible
    await page.getByRole('button', { name: /Alerts/i }).click();
    await expect(page.locator('.alerts-drawer-day2')).toBeVisible();
    await expect(page.locator('.alerts-drawer-day2')).not.toContainText(privateGraphName);

    // Open Deliveries drawer and verify GET /api/deliveries returns 0 deliveries from User A
    const deliveriesReq = page.waitForResponse(
      (res) => res.url().includes('/api/deliveries') && res.request().method() === 'GET'
    );
    await page.getByRole('button', { name: /Deliveries/i }).click();
    const delRes = await deliveriesReq;
    expect(delRes.status()).toBe(200);
    const delJson = await delRes.json();
    expect(delJson.deliveries).toEqual([]);
  });
});
