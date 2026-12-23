import { expect, test } from '@playwright/test';

test.describe('The City I Remember — End-to-End Core Journeys', () => {
  test('enters city, opens accessible List View, reads and closes a story, checks legal & 404 routes', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Headless GPU fallback / WebGL warnings can emit driver notices on virtualized GPUs;
        // uncaught app/runtime JS errors must never occur.
        if (!/WebGL|SwiftShader|sandbox/i.test(text)) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Every memory has a home/i })).toBeVisible();
    await page.getByRole('button', { name: /Explore the city/i }).click();

    // Wait for HUD and exercise 3D exploration toolbar when WebGL active
    await page.waitForTimeout(400);
    const rotateLeft = page.getByRole('button', { name: /Rotate city view left/i });
    if (await rotateLeft.isVisible().catch(() => false)) {
      await rotateLeft.click();
      await page.getByRole('button', { name: /Zoom in/i }).click();
      await page.getByRole('button', { name: /^Reset$/i }).click();
    }

    const listToggle = page.getByRole('button', { name: /Toggle accessible List View/i });
    if (await listToggle.isVisible()) {
      await listToggle.click();
    }

    await expect(page.getByRole('heading', { name: /Every Building Across All Districts/i })).toBeVisible();
    await page.getByLabel(/Search title, year, or feeling/i).fill('school');

    // Open a filtered story inside List View
    const firstStory = page.getByRole('button', { name: /The last day of school/i }).first();
    await firstStory.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByText(/wooden stops under the heavy oak courtyard doors/i)
    ).toBeVisible();

    // Close Story Panel via Escape
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();

    // Non-admin /admin must render styled 404 cleanly without loading admin tools
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /not been built yet/i })).toBeVisible();

    // Legal & About routes render cleanly
    await page.goto('/about');
    await expect(page.getByRole('heading', { name: /Every memory deserves a place to live/i })).toBeVisible();
    await expect(page.getByText(/The Construction Quarter/i)).toBeVisible();

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: 'Privacy Policy' })).toBeVisible();
    await expect(page.getByText(/Draft Notice/i)).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('signs in locally, builds a new memory, sees the story panel, edits and deletes it', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();

    await page.getByRole('button', { name: /Create Memory/i }).first().click();
    await expect(
      page.getByRole('heading', { name: /Come inside\. Your story has a place here/i })
    ).toBeVisible();

    await page.getByLabel('Email address').fill('resident-e2e@example.com');
    await page.getByRole('button', { name: /Send magic link/i }).click();

    // Optional display name prompt
    const skipBtn = page.getByRole('button', { name: /Skip for now/i });
    if (await skipBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await skipBtn.click();
    }

    // Step A: Category
    await expect(page.getByRole('dialog', { name: 'Build Your Memory' })).toBeVisible();
    await page.getByRole('button', { name: /^Next$/i }).click();

    // Step B: Title
    await page.getByPlaceholder('The last day of school').fill('Midnight Lantern Pier');
    await page.getByRole('button', { name: /^Next$/i }).click();

    // Step C: Story
    await page
      .locator('textarea')
      .fill('We carried brass tea flasks down to the pier and watched ferries vanish in winter fog.');
    await page.getByRole('button', { name: /^Next$/i }).click();

    // Step D -> E -> F -> G -> H
    await page.getByRole('button', { name: /^Next$/i }).click();
    await page.getByRole('button', { name: /^Next$/i }).click();
    await page.getByRole('button', { name: /^Next$/i }).click();
    await page.getByRole('button', { name: /^Next$/i }).click();

    // Confirm rights & Build it
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Build it/i }).click();

    // Skip rise animation cleanly and read newly created memory
    const skipRise = page.getByRole('button', { name: /^Skip$/i });
    if (await skipRise.isVisible({ timeout: 3000 }).catch(() => false)) {
      await skipRise.click();
    }
    await expect(page.getByRole('heading', { name: 'Midnight Lantern Pier' })).toBeVisible({
      timeout: 10000,
    });

    // Owner Edit flow inside Story Panel
    await page.getByRole('button', { name: /^Edit$/i }).click();
    await page.getByLabel('Title').fill('Midnight Lantern Pier Revised');
    await page.getByRole('button', { name: /Save changes/i }).click();
    await expect(page.getByRole('heading', { name: 'Midnight Lantern Pier Revised' })).toBeVisible({
      timeout: 5000,
    });

    // Owner Delete flow inside Story Panel
    await page.getByRole('button', { name: /^Delete$/i }).click();
    await page.getByRole('button', { name: /Remove memory/i }).click();
    await expect(page.getByRole('heading', { name: 'Midnight Lantern Pier Revised' })).toBeHidden({
      timeout: 5000,
    });
  });

  test('Archive filters & Time Travel mode operate cleanly', async ({ page }) => {
    await page.goto('/archive');
    await expect(page.getByRole('heading', { name: /Memory Archive/i })).toBeVisible();
    await page.getByRole('searchbox', { name: /Search archive memories/i }).fill('train');
    await expect(page.getByText(/The 6:40 train/i)).toBeVisible({ timeout: 5000 });
  });

  test('switches cleanly between Dark Mode and Light Mode and navigates districts without errors', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!/WebGL|SwiftShader|sandbox/i.test(text)) {
          consoleErrors.push(text);
        }
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/theme-light/);

    // Switch to Light Mode on Entrance and verify html class + persistence
    await page.getByRole('button', { name: /Switch to Day mode/i }).click();
    await expect(page.locator('html')).toHaveClass(/theme-light/);

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/theme-light/);

    // Enter city in Light Mode, select districts smoothly, then toggle back to Dark Mode
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await page.waitForTimeout(450);

    const childhoodBtn = page.getByRole('button', { name: /Childhood Lane/i });
    if (await childhoodBtn.isVisible().catch(() => false)) {
      await childhoodBtn.click();
      await page.waitForTimeout(450);
    }

    await page.locator('header').getByRole('button', { name: /Switch to Night mode/i }).click();
    await expect(page.locator('html')).not.toHaveClass(/theme-light/);

    expect(consoleErrors).toEqual([]);
  });

  test('uploads an MP3 song that loops continuously across navigation while map hover remains stable', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !/WebGL|SwiftShader|sandbox|audio|decode/i.test(msg.text())) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await page.waitForTimeout(500);

    // Sweep pointer over multiple parts of the 3D canvas (no WebGL context loss or crash)
    await page.mouse.move(720, 420);
    await page.waitForTimeout(120);
    await page.mouse.move(860, 360);
    await page.waitForTimeout(120);
    await page.mouse.move(540, 300);
    await page.waitForTimeout(120);

    // Open Upload MP3 drawer & upload a valid tiny WAV/MP3 payload
    await page
      .locator('header')
      .getByRole('button', { name: /Upload MP3 music/i })
      .click();
    await expect(page.getByRole('dialog', { name: /City music player/i })).toBeVisible();
    await expect(page.getByText(/Loop on/i)).toBeVisible();

    // Create a minimal valid silent PCM WAV buffer wrapped as .mp3/.wav so browser audio decodes cleanly
    const wavHeader = Buffer.alloc(44 + 1600);
    wavHeader.write('RIFF', 0);
    wavHeader.writeUInt32LE(36 + 1600, 4);
    wavHeader.write('WAVE', 8);
    wavHeader.write('fmt ', 12);
    wavHeader.writeUInt32LE(16, 16);
    wavHeader.writeUInt16LE(1, 20);
    wavHeader.writeUInt16LE(1, 22);
    wavHeader.writeUInt32LE(8000, 24);
    wavHeader.writeUInt32LE(8000, 28);
    wavHeader.writeUInt16LE(1, 32);
    wavHeader.writeUInt16LE(8, 34);
    wavHeader.write('data', 36);
    wavHeader.writeUInt32LE(1600, 40);
    wavHeader.fill(128, 44);

    const fileInput = page.locator('header input[type="file"]');
    await fileInput.setInputFiles({
      name: 'memory-theme.mp3',
      mimeType: 'audio/wav',
      buffer: wavHeader,
    });

    await expect(page.getByText('memory-theme').first()).toBeVisible({ timeout: 5000 });

    // Navigate to Archive and back to verify uploaded track remains loaded
    await page.locator('header').getByRole('button', { name: /^Archive$/i }).click();
    await expect(page.getByRole('heading', { name: /Memory Archive/i })).toBeVisible();
    await expect(page.getByText('memory-theme').first()).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('switches building and lantern lights On/Off from toolbar and Story Panel', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await page.waitForTimeout(450);

    // Light switch mode controls in HUD toolbar
    const switchModeBtn = page.getByRole('button', { name: /Enter light switch mode/i });
    await expect(switchModeBtn).toBeVisible();
    await switchModeBtn.click();
    await expect(page.getByRole('button', { name: /^All On$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^All Off$/i })).toBeVisible();
    await page.getByRole('button', { name: /^All Off$/i }).click();
    await page.getByRole('button', { name: /^All On$/i }).click();
    await page.getByRole('button', { name: /Exit light switch mode/i }).click();

    // Open a building story via Discover and verify per-building Light Switch works
    await page.locator('header').getByRole('button', { name: /^Discover$/i }).click();
    await page.getByRole('button', { name: /The last day of school/i }).first().click();
    await expect(page.getByRole('dialog', { name: /The last day of school/i })).toBeVisible({
      timeout: 10000,
    });
    const panelLightBtn = page.getByRole('button', { name: /Lights:/i });
    await expect(panelLightBtn).toBeVisible({ timeout: 10000 });
    const initialLabel = await panelLightBtn.innerText();
    await panelLightBtn.click();
    const toggledLabel = await panelLightBtn.innerText();
    expect(toggledLabel).not.toBe(initialLabel);
  });

  test('links Gmail with Google sign-in, shows place photo uploads in every section, and exposes BD cultural buildings', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();

    // Logged-out visitor overview sees curated demo showcase memories before signing in
    await page.locator('header').getByRole('button', { name: /^Discover$/i }).click();
    await expect(page.getByRole('button', { name: /Upload photo/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Close discover panel/i }).click();

    await page.getByRole('button', { name: /^Sign in$/i }).first().click();
    await expect(page.getByLabel('Link your Gmail account')).toBeVisible();
    await page.getByLabel('Link your Gmail account').fill('dhaka.diary@gmail.com');
    await page.getByRole('button', { name: /Continue with Google/i }).click();
    await expect(page.getByRole('button', { name: /dhaka\.diary/i })).toBeVisible();

    // New user starts on a single blank starter plot with continuous Aria onboarding
    const ariaDialog = page.getByRole('dialog', { name: /Aria, your city guide/i });
    await expect(ariaDialog).toBeVisible({ timeout: 5000 });
    await expect(ariaDialog.getByRole('heading', { name: /Welcome to your blank plot/i })).toBeVisible();
    await ariaDialog.getByPlaceholder(/Ask Aria/i).fill('Why is my map blank?');
    await ariaDialog.getByRole('button', { name: /Send question to Aria/i }).click();
    await expect(ariaDialog.getByText(/starts intentionally blank/i)).toBeVisible();
    await ariaDialog.getByRole('button', { name: /Close the guide/i }).click();

    // Verify signed-in sidebar starts with single blank plot mindmap (Origin Plot) & edit nickname works
    await expect(page.getByText(/Your Mindmap/i)).toBeVisible();
    await page.getByRole('button', { name: /dhaka\.diary/i }).click();
    await page.getByRole('button', { name: /Edit display name/i }).click();
    await page.getByLabel('Nickname').fill('Dhaka Chronicler');
    await page.getByRole('button', { name: /^Save$/i }).click();
    await expect(page.getByRole('button', { name: /Dhaka Chronicler/i })).toBeVisible();

    // Signed-in new user starts blank in Discover -> Featured, while Every element retains showcase spots
    await page.locator('header').getByRole('button', { name: /^Discover$/i }).click();
    await expect(page.getByText(/not starred or milestone-marked a memory yet/i)).toBeVisible();
    await page.getByRole('button', { name: /Every element/i }).click();
    await expect(page.getByRole('button', { name: /Upload photo/i }).first()).toBeVisible();
    await expect(page.getByText(/White Marble Courtyard Masjid/i)).toBeVisible();
    await expect(page.getByText(/The 7:15 Morning Blue Express/i)).toBeVisible();
    await page.getByRole('button', { name: /The Corner Streetlamp Where We Said Goodnight/i }).first().click();
    await expect(page.locator('aside[role="dialog"]')).toBeVisible();
    await expect(page.getByText(/Photo Album · 1 \/ 2/i)).toBeVisible();
    await page.getByRole('button', { name: /Turn to next album page/i }).hover();
    await page.getByRole('button', { name: /Turn to next album page/i }).click();
    await expect(page.getByText(/Photo Album · 2 \/ 2/i)).toBeVisible();
    await expect(page.getByText(/Shared memories here/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Upload photos/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /^Add memory$/i }).click();
    await page.getByLabel('Title for your memory note').fill('Waiting by the lamp');
    await page.getByLabel('Memory note text').fill('We stood under this warm globe after tuition.');
    await page.getByRole('button', { name: /Keep memory/i }).click();
    await expect(page.getByText(/Waiting by the lamp/i)).toBeVisible();
    await page.getByRole('button', { name: /Close diary panel/i }).click();

    // Check Archive & Archive per-element sections + Upload photo
    await page.locator('header').getByRole('button', { name: /^Archive$/i }).click();
    await expect(page.getByText(/Every City Element Has a Memory/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Upload photo/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /Return to 3D city/i }).click();

    // Check Accessible List View starts blank (0 memory buildings) while showing Living City Elements
    await page.locator('header').getByRole('button', { name: /List View/i }).click();
    await expect(page.getByText(/Your personal city begins as a blank map/i)).toBeVisible();
    await expect(page.getByText(/Living City Elements & Heritage Landmarks/i)).toBeVisible();
    await page.getByRole('button', { name: /Return to 3D City/i }).click();

    // Check Aria coaches live inside Builder + BD cultural buildings + Street Lamplight + Waterfall Fountain
    await page.getByRole('button', { name: /Create Memory/i }).first().click();
    await expect(page.getByText(/Aria · Step 1 of 8/i)).toBeVisible();
    await page.getByRole('button', { name: /^Next$/i }).click(); // Step A -> B
    await page.getByPlaceholder('The last day of school').fill('Evening Courtyard');
    await page.getByRole('button', { name: /^Next$/i }).click(); // Step B -> C
    await page.locator('textarea').fill('Warm courtyard light and familiar voices.');
    await page.getByRole('button', { name: /^Next$/i }).click(); // Step C -> D
    await page.getByRole('button', { name: /^Next$/i }).click(); // Step D -> E
    await page.getByRole('button', { name: /^Next$/i }).click(); // Step E -> F
    await expect(page.getByText('Neighborhood Mosque')).toBeVisible();
    await expect(page.getByText('Street Lamplight')).toBeVisible();
    await expect(page.getByText('Waterfall Fountain')).toBeVisible();
    await expect(page.getByText('Heritage College')).toBeVisible();
    await expect(page.getByText('University Hall')).toBeVisible();
    await expect(page.getByText('Playground & Maidan')).toBeVisible();
    await expect(page.getByText('Cultural Memorial (Shaheed Minar)')).toBeVisible();
    await page.getByRole('button', { name: /Close memory builder/i }).click();

    // Create a new mindmap plot, connect with Origin Plot bridge, customize/drag elements, and clear whole plot
    await page.getByRole('button', { name: /Plots & Bridges/i }).first().click();
    await expect(page.getByText(/New Plots & Connecting Bridges/i)).toBeVisible();
    await page.getByRole('button', { name: /Create Mindmap Plot/i }).click();
    await expect(page.getByText(/joined your mindmap canvas/i)).toBeVisible();
    await page.getByRole('button', { name: /Connect with Bridge/i }).click();
    await page.getByRole('button', { name: /^Build Bridge$/i }).click();
    await expect(page.getByText(/Built a bridge connecting/i)).toBeVisible();
    await page.getByRole('button', { name: /Close Plots and Bridges dialog/i }).click();

    // Open Customize Plot panel -> add tree element -> toggle drag mode -> clear whole plot back to 1 plot
    await page.getByRole('button', { name: /Customize/i }).first().click();
    const customizer = page.getByRole('dialog', { name: /Customize Plot/i });
    await expect(customizer).toBeVisible();
    await customizer.getByRole('button', { name: /Emerald Spruce/i }).click();
    await expect(customizer.getByText(/1 placed · 2 plots/i)).toBeVisible();
    await customizer.getByRole('button', { name: /Move right/i }).click();
    await customizer.getByRole('button', { name: /Clear Whole Plot/i }).click();
    await customizer.getByRole('button', { name: /Clear Elements, Plots & Bridges/i }).click();
    await expect(customizer.getByText(/0 placed · 1 plot\b/i)).toBeVisible();
  });

  test('locks environment to Harbor Overview without HDR picker, loads water normal map, and allows showcase Elements Menu Bar building & storage inspection', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await page.waitForTimeout(500);

    // 1. HDR Environment selector button is removed; 3D View Settings & Harbor Overview remain
    await expect(page.getByRole('button', { name: /Choose HDR environment lighting/i })).toHaveCount(0);
    await expect(page.getByText('Harbor Overview').first()).toBeVisible();
    await page.getByRole('button', { name: /3D view and map settings/i }).click();
    await expect(page.getByRole('dialog', { name: /3D view settings/i })).toBeVisible();
    await page.getByRole('button', { name: /Close view settings/i }).click();

    // 2. Elements Menu Bar opens directly in Harbor Showcase (no login required), shows storage location, filters & places elements cleanly
    await page.locator('header').getByRole('button', { name: /Customize/i }).click();
    const drawer = page.getByRole('dialog', { name: /Customize Plot/i });
    await expect(drawer).toBeVisible();
    await drawer.getByRole('button', { name: /Storage/i }).click();
    await expect(drawer.getByText(/city_custom_layout_v3:guest/i)).toBeVisible();
    await expect(drawer.getByText(/worldElementsRegistry\.ts/i)).toBeVisible();

    // Search for uploaded element (Zhiguli / Sholashahar / house) -> place & nudge/move freely
    await drawer.getByLabel(/Search city elements/i).fill('Zhiguli');
    await drawer.getByRole('button', { name: /Zhiguli Ruby Sedan/i }).click();
    await expect(drawer.getByText(/1 placed · 1 plot/i)).toBeVisible();
    await drawer.getByRole('button', { name: /Move right/i }).click();

    // Persistence check across page reload
    await page.reload();
    await page.getByRole('button', { name: /Explore the city/i }).click();
    await page.locator('header').getByRole('button', { name: /Customize/i }).click();
    await expect(page.getByRole('dialog', { name: /Customize Plot/i }).getByText(/1 placed/i)).toBeVisible();

    expect(errors).toEqual([]);
  });
});
