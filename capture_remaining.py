import asyncio
from playwright.async_api import async_playwright
import os

sites = [
    ("03-raycast", "https://raycast.com"),
    ("11-chronicle", "https://chronicle.so"),
    ("12-cron", "https://cron.com"),
    ("13-awwwards", "https://awwwards.com"),
    ("14-vercel-dashboard", "https://vercel.com/dashboard"),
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
