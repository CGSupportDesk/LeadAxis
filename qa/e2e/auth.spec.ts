import { expect, request as playwrightRequest, test } from '@playwright/test'

test.describe('LeadAxis authentication boundary', () => {
  test('reports a non-sensitive application health status', async ({ request }) => {
    const response = await request.get('/api/health')
    expect(response.status()).toBe(200)
    await expect(response.json()).resolves.toMatchObject({ ok: true, app: 'LeadAxis', database: 'reachable' })
  })

  test('renders the branded login page', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle('LeadAxis')
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Username' })).toBeVisible()
    await expect(page.getByRole('textbox', { name: /Password/ })).toBeVisible()
    await expect(page.getByRole('checkbox', { name: /Remember me/ })).toBeVisible()
  })

  test('toggles password visibility', async ({ page }) => {
    await page.goto('/')
    const password = page.getByRole('textbox', { name: /Password/ })
    await expect(password).toHaveAttribute('type', 'password')
    await page.getByRole('button', { name: 'Show' }).click()
    await expect(page.getByRole('textbox', { name: /Password/ })).toHaveAttribute('type', 'text')
    await page.getByRole('button', { name: 'Hide' }).click()
    await expect(page.getByRole('textbox', { name: /Password/ })).toHaveAttribute('type', 'password')
  })

  test('protects the session endpoint when signed out', async ({ request }) => {
    const response = await request.get('/api/auth/me')
    expect(response.status()).toBe(401)
    await expect(response.json()).resolves.toMatchObject({ error: 'Authentication required' })
  })

  test('returns a generic error for invalid credentials', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Username' }).fill('invalid-user')
    await page.getByRole('textbox', { name: /Password/ }).fill('invalid-password')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.locator('.form-error[role="alert"]')).toContainText('Incorrect username or password')
  })
})

test.describe('LeadAxis authenticated CRM smoke', () => {
  const username = process.env.E2E_USERNAME
  const password = process.env.E2E_PASSWORD
  test.skip(!username || !password, 'Set E2E_USERNAME and E2E_PASSWORD for an isolated authenticated deployment')

  test('logs in, creates a lead, visits pipeline and calendar, then signs out', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Username' }).fill(username!)
    await page.getByRole('textbox', { name: /Password/ }).fill(password!)
    await page.getByRole('button', { name: 'Sign in' }).click()
    const passwordChangeHeading = page.getByRole('heading', { name: 'Set a new password' })
    const overviewHeading = page.getByRole('heading', { name: 'Sales overview' })
    await expect(passwordChangeHeading.or(overviewHeading)).toBeVisible()
    if (await passwordChangeHeading.isVisible()) {
      await page.getByRole('textbox', { name: 'Current password' }).fill(password!)
      await page.getByRole('textbox', { name: 'New password' }).fill('LeadAxisE2e12!')
      await page.getByRole('button', { name: 'Update password' }).click()
    }
    await expect(overviewHeading).toBeVisible()

    await page.getByRole('button', { name: 'Leads', exact: true }).click()
    await page.getByRole('button', { name: 'Add new lead', exact: true }).click()
    const testLeadName = `E2E Lead ${Date.now()}`
    await page.getByRole('textbox', { name: 'Business name' }).fill(testLeadName)
    await page.getByRole('textbox', { name: 'Owner name' }).fill('E2E Owner')
    await page.getByRole('textbox', { name: 'Phone number' }).fill(`+919${Date.now()}`)
    const followUpDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10)
    await page.getByRole('textbox', { name: 'Next follow-up' }).fill(followUpDate)
    const leadForm = page.locator('form.modal')
    const saveLead = leadForm.getByRole('button', { name: 'Save lead', exact: true })
    await expect(saveLead).toBeVisible()
    await saveLead.click()
    await expect(leadForm).toHaveCount(0)
    await expect(page.locator('button.lead-name-button').filter({ hasText: testLeadName })).toBeVisible()

    await page.getByRole('button', { name: 'Pipeline' }).click()
    await expect(page.getByRole('heading', { name: 'Pipeline board' })).toBeVisible()
    await page.getByRole('button', { name: 'Calendar' }).click()
    await expect(page.getByRole('heading', { name: 'Follow-up calendar' })).toBeVisible()
    await page.getByRole('button', { name: 'Agenda' }).click()
    await expect(page.locator('.follow-up-card').filter({ hasText: 'E2E Owner' })).toBeVisible()
    await page.getByRole('button', { name: 'Team performance' }).click()
    await expect(page.getByRole('heading', { name: 'Team performance report' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Save target' })).toBeVisible()
    await page.getByTitle('Sign out').click()
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })
})

test.describe('LeadAxis division isolation', () => {
  async function signIn(page: import('@playwright/test').Page, username: string) {
    await page.goto('/')
    await page.getByRole('textbox', { name: 'Username' }).fill(username)
    await page.getByRole('textbox', { name: /Password/ }).fill('LeadAxisDemo12!')
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByRole('heading', { name: 'Sales overview' })).toBeVisible()
  }

  test('keeps Studio and EdTech employee leads isolated', async ({ page }) => {
    test.skip(process.env.E2E_LOCAL_SEED !== '1', 'Requires the isolated CI seed')
    await signIn(page, 'demo.studio')
    await expect(page.getByRole('button', { name: 'Users', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Team performance', exact: true })).toHaveCount(0)
    await expect(page.locator('button.lead-name-button').filter({ hasText: 'Studio Demo Lead' })).toBeVisible()
    await expect(page.locator('button.lead-name-button').filter({ hasText: 'EdTech Demo Lead' })).toHaveCount(0)
    await page.getByTitle('Sign out').click()
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await signIn(page, 'demo.edtech')
    await expect(page.locator('button.lead-name-button').filter({ hasText: 'EdTech Demo Lead' })).toBeVisible()
    await expect(page.locator('button.lead-name-button').filter({ hasText: 'Studio Demo Lead' })).toHaveCount(0)
  })

  test('scopes authenticated lead API responses by employee division', async () => {
    test.skip(process.env.E2E_LOCAL_SEED !== '1', 'Requires the isolated CI seed')
    const baseURL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3000'
    const studio = await playwrightRequest.newContext({ baseURL })
    const edtech = await playwrightRequest.newContext({ baseURL })
    try {
      await studio.post('/api/auth/login', { data: { username: 'demo.studio', password: 'LeadAxisDemo12!' } })
      await edtech.post('/api/auth/login', { data: { username: 'demo.edtech', password: 'LeadAxisDemo12!' } })
      const studioResponse = await studio.get('/api/leads')
      const edtechResponse = await edtech.get('/api/leads')
      expect(studioResponse.ok()).toBe(true)
      expect(edtechResponse.ok()).toBe(true)
      const studioPayload = await studioResponse.json()
      const edtechPayload = await edtechResponse.json()
      expect(studioPayload.items.map((item: { businessName: string }) => item.businessName)).toEqual(['Studio Demo Lead'])
      expect(edtechPayload.items.map((item: { businessName: string }) => item.businessName)).toEqual(['EdTech Demo Lead'])
    } finally {
      await studio.dispose()
      await edtech.dispose()
    }
  })
})
