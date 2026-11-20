# 入场艺术字素材

使用内置 gpt-image 图像工具，从用户提供的参考图中提取艺术字，分别生成三套带透明 Alpha 通道的 PNG。页面按本地时间与小屋光照同步选择素材。

- `title-day.png`：深青色与铜金色，白天。
- `title-dusk.png`：暖白与玫瑰金，黄昏。
- `title-night.png`：象牙白与琥珀金，夜晚。

原始文件保留生成的透明度；入场 Canvas 自动收拢透明留白，浮动展示 2 秒后消散。图片加载失败时使用本地字体回退。

## 生成提示词

### Day

Use case: background-extraction. Asset type: transparent website arrival title overlay, daytime variant.
Input image: attached cabin image is edit target. Isolate ONLY the complete calligraphic title artwork: exact Chinese "木杉的" on upper line and "数字小屋" on larger lower line; small outline cabin to left of upper line, and elegant elliptical trail encircling lower lettering. Match original calligraphic strokes and compact horizontal layout. Restyle ONLY title colors for daytime: deep petrol teal for upper lettering, rich copper gold brushwork for main lettering and small house, delicate champagne solar highlights on trail, crisp legibility on a light misty blue background (but do not include that background). Restrained glow, warm daylight, subtle golden dust.
Remove ALL sky, room, moon, clouds, leaves, ground. Real transparent alpha background including between letters and inside orbit, no black, no white, no checkerboard. Tight safe 3:2 landscape composition with all strokes and glow fully inside edges. No other text. Clean isolated title artwork only.

### Dusk

Use case: background-extraction. Asset type: transparent website arrival title overlay, dusk variant.
Input image: attached cabin image is edit target. Extract ONLY the complete artwork above room: exact calligraphic Chinese "木杉的" on upper line and larger "数字小屋" on lower line; small glowing outline cabin left of upper line, and elegant thin elliptical golden light trail around main title. Preserve original flowing calligraphy and balanced compact horizontal layout. Restyle only artwork for sunset: upper line luminous warm ivory with soft peach edges, lower line copper-orange gold with pale champagne highlights, cabin and orbit softly glowing amber, very sparse fine rose-gold dust. Elegant sunset light.
Remove all sky, clouds, moon, room, scenery, stars, leaves, ground and dark backdrop. Genuine transparent alpha background including between all strokes and inside ellipse, no rendered checkerboard. Safe tight 3:2 landscape framing, preserve full strokes and glow without cropping. No additional text. Clean isolated artwork only.

### Night

Use case: background-extraction. Asset type: transparent website arrival title overlay, night variant.
Input image: attached cabin image is the edit target. Extract ONLY the complete calligraphic title artwork above the room: exact Chinese text "木杉的" on upper line, "数字小屋" on larger lower line; the small glowing outline house to the left of upper line; elegant elliptical golden light trail around the lower line and a very small amount of fine golden sparks. Preserve the reference's flowing brush lettering, balanced compact horizontal composition and warm ivory/golden orange night glow.
Remove ALL room, sky, stars, moon, clouds, leaves, scenery, ground and dark backdrop. Truly transparent alpha background, including inside the elliptical trail and between all letters; no checkerboard rendered into image. Tight but safe framing around artwork, 3:2 landscape canvas, keep all strokes and glow inside edges. No other text. Deliver only clean isolated title artwork.

