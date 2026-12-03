import asyncio
from playwright.async_api import async_playwright
import os

sites = [
    ("01-linear-app", "https://linear.app"),
    ("02-vercel", "https://vercel.com"),
    ("03-raycast", "https://raycast.com"),
    ("04-arc", "https://arc.net"),
    ("05-notion", "https://notion.so"),
    ("06-github", "https://github.com"),
    ("07-stripe", "https://stripe.com"),
    ("08-figma", "https://figma.com"),
    ("09-supabase", "https://supabase.com"),
    ("10-shadcn-ui", "https://ui.shadcn.com"),
    ("11-chronicle", "https://chronicle.so"),
    ("12-cron", "https://cron.com"),
]

async def capture():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            viewport={"width": 1400, "height": 900},
            device_scale_factor=1
        )
        
        for name, url in sites:
            try:
                page = await context.new_page()
                await page.goto(url, wait_until="networkidle", timeout=30000)
                await page.wait_for_timeout(2000)
                
                # 1400x900
                await page.screenshot(
                    path=f"/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/DESIGN_REFS/{name}-1400x900.png",
                    full_page=False
                )
                
                # 900x700 - resize viewport
                await page.set_viewport_size({"width": 900, "height": 700})
                await page.wait_for_timeout(500)
                await page.screenshot(
                    path=f"/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/DESIGN_REFS/{name}-900x700.png",
                    full_page=False
                )
                
                print(f"✓ Captured {name}")
                await page.close()
            except Exception as e:
                print(f"✗ Failed {name}: {e}")
        
        await browser.close()

asyncio.run(capture())
