// Finish through the same blank-sea gesture used on a phone, preserving selection.
export async function finishText(page) {
  if (!await page.locator('.tw-app.is-editing').count()) return;
  const point = await page.evaluate(() => {
    const sea = document.querySelector('.tw-sea-tap'), app = document.querySelector('.tw-app').getBoundingClientRect();
    for (let y = app.top + 115; y < app.bottom - 30; y += 20)
      for (const x of [12, app.width - 12, app.width / 2])
        if (document.elementFromPoint(x, y) === sea) return { x, y };
    return null;
  });
  if (!point) throw new Error('No exposed sea to finish editing');
  await page.mouse.click(point.x, point.y);
  await page.locator('.tw-app:not(.is-editing)').waitFor();
}
