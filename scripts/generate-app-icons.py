#!/usr/bin/env python3
"""Render the app icon and splash images from the path data in assets/logo-mark.svg.

Needs Google Chrome (renders the SVG) and Pillow (resizes). Run from the repo root.
"""

import json
import re
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / 'assets'
ANDROID_RES = ROOT / 'android/app/src/main/res'
XCASSETS = ROOT / 'ios/MallE/Images.xcassets'

VIOLET = '#5B16EB'
VIOLET_DARK = '#B9A2FF'
ICON_BACKGROUND = '#AECFE6'
MARK_WIDTH, MARK_HEIGHT = 100, 50.9
# Width of the "m" on the 108 dp adaptive layer; its corners stay inside the 66 dp safe circle.
ADAPTIVE_MARK = 56
# The loading screen draws the "m" 56 dp high, so the splash screen uses the same size.
SPLASH_HEIGHT = 56
SPLASH_WIDTH = SPLASH_HEIGHT * MARK_WIDTH / MARK_HEIGHT
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}

SHAPE, HIGHLIGHTS = re.findall(r' d="([^"]+)"', (ASSETS / 'logo-mark.svg').read_text())


def mark(fill, highlights=True):
    body = f'<path fill="{fill}" fill-rule="evenodd" d="{SHAPE}"/>'
    if highlights:
        body += f'<path fill="#FFFFFF" d="{HIGHLIGHTS}"/>'
    return body


def placed(body, canvas, width):
    """Center the mark on a square canvas at the given width."""
    scale = width / MARK_WIDTH
    x = (canvas - width) / 2
    y = (canvas - MARK_HEIGHT * scale) / 2
    return f'<g transform="translate({x:.3f} {y:.3f}) scale({scale:.5f})">{body}</g>'


def glow():
    return (
        '<filter id="glow" x="-30%" y="-60%" width="160%" height="220%">'
        '<feGaussianBlur stdDeviation="3"/></filter>'
        f'<path fill="#FFFFFF" stroke="#FFFFFF" stroke-width="5" filter="url(#glow)" d="{SHAPE}"/>'
    )


def svg(canvas, body):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{canvas}" height="{canvas}" '
        f'viewBox="0 0 {canvas} {canvas}">{body}</svg>\n'
    )


SOURCES = {
    # iOS icon and the Android icons for versions without adaptive icons.
    'app-icon': svg(1024, f'<rect width="1024" height="1024" fill="{ICON_BACKGROUND}"/>'
                    + placed(glow() + mark(VIOLET), 1024, 760)),
    'adaptive-icon-foreground': svg(108, placed(glow() + mark(VIOLET), 108, ADAPTIVE_MARK)),
    'adaptive-icon-monochrome': svg(108, placed(mark('#000000', highlights=False), 108, ADAPTIVE_MARK)),
    'splash-icon': svg(288, placed(mark(VIOLET), 288, SPLASH_WIDTH)),
    'splash-icon-dark': svg(288, placed(mark(VIOLET_DARK), 288, SPLASH_WIDTH)),
}


def render(markup, width, height, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'page.html'
        page.write_text(
            f'<style>html,body{{margin:0}}svg{{display:block;width:{width}px;height:{height}px}}</style>{markup}'
        )
        subprocess.run(
            ['google-chrome', '--headless=new', '--disable-gpu', '--hide-scrollbars',
             '--force-device-scale-factor=1', '--default-background-color=00000000',
             f'--window-size={max(width, 600)},{max(height, 600)}', f'--screenshot={out}', page.as_uri()],
            check=True, capture_output=True,
        )
    Image.open(out).convert('RGBA').crop((0, 0, width, height)).save(out)


def resized(image, size):
    return image.resize((size, size), Image.Resampling.LANCZOS)


def masked(image, shape):
    """Cut a legacy launcher icon to a rounded square or a circle, with a small margin."""
    size = image.width
    mask = Image.new('L', (size, size), 0)
    draw = ImageDraw.Draw(mask)
    margin = size // 24
    box = (margin, margin, size - margin, size - margin)
    if shape == 'round':
        draw.ellipse(box, fill=255)
    else:
        draw.rounded_rectangle(box, radius=size // 8, fill=255)
    out = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    out.paste(image, (0, 0), mask)
    return out


def android_vector(viewport_width, viewport_height, width_dp, height_dp, fill, highlights, group):
    paths = f'    <path android:fillColor="{fill}" android:fillType="evenOdd" android:pathData="{SHAPE}"/>\n'
    if highlights:
        paths += f'    <path android:fillColor="#FFFFFF" android:pathData="{HIGHLIGHTS}"/>\n'
    if group:
        scale, x, y = group
        paths = (
            f'  <group android:scaleX="{scale:.5f}" android:scaleY="{scale:.5f}" '
            f'android:translateX="{x:.3f}" android:translateY="{y:.3f}">\n{paths}  </group>\n'
        )
    return (
        '<!-- Written by scripts/generate-app-icons.py -->\n'
        '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
        f'    android:width="{width_dp:g}dp" android:height="{height_dp:g}dp"\n'
        f'    android:viewportWidth="{viewport_width:g}" android:viewportHeight="{viewport_height:g}">\n'
        f'{paths}</vector>\n'
    )


def centered_group(canvas, width):
    scale = width / MARK_WIDTH
    return scale, (canvas - width) / 2, (canvas - MARK_HEIGHT * scale) / 2


def write_android_vectors():
    drawable = ANDROID_RES / 'drawable'
    (drawable / 'ic_launcher_monochrome.xml').write_text(android_vector(
        108, 108, 108, 108, '#000000', False, centered_group(108, ADAPTIVE_MARK)))
    (drawable / 'splash_icon.xml').write_text(android_vector(
        288, 288, 288, 288, '@color/splash_mark', True, centered_group(288, SPLASH_WIDTH)))
    (drawable / 'splash_mark.xml').write_text(android_vector(
        MARK_WIDTH, MARK_HEIGHT, round(SPLASH_WIDTH, 2), SPLASH_HEIGHT, '@color/splash_mark', True, None))


def write_ios_splash_logo():
    folder = XCASSETS / 'SplashScreenLogo.imageset'
    folder.mkdir(exist_ok=True)
    images = []
    for suffix, color, appearance in (('', VIOLET, None), ('-dark', VIOLET_DARK, 'dark')):
        markup = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {MARK_WIDTH} {MARK_HEIGHT}" '
            f'preserveAspectRatio="none">{mark(color)}</svg>'
        )
        for scale in (1, 2, 3):
            name = f'splash-logo{suffix}@{scale}x.png'
            render(markup, round(SPLASH_WIDTH * scale), SPLASH_HEIGHT * scale, folder / name)
            entry = {'filename': name, 'idiom': 'universal', 'scale': f'{scale}x'}
            if appearance:
                entry['appearances'] = [{'appearance': 'luminosity', 'value': appearance}]
            images.append(entry)
    contents = {'images': images, 'info': {'author': 'expo', 'version': 1}}
    (folder / 'Contents.json').write_text(json.dumps(contents, indent=2) + '\n')


def main():
    for name, markup in SOURCES.items():
        (ASSETS / f'{name}.svg').write_text(markup)
        size = 288 * 4 if name.startswith('splash') else 1024
        render(markup, size, size, ASSETS / f'{name}.png')

    icon = Image.open(ASSETS / 'app-icon.png').convert('RGB')
    icon.save(ASSETS / 'app-icon.png')
    icon.save(XCASSETS / 'AppIcon.appiconset/App-Icon-1024x1024@1x.png')

    foreground = Image.open(ASSETS / 'adaptive-icon-foreground.png')
    for density, factor in DENSITIES.items():
        folder = ANDROID_RES / f'mipmap-{density}'
        resized(foreground, round(108 * factor)).save(folder / 'ic_launcher_foreground.webp', lossless=True)
        legacy = resized(icon.convert('RGBA'), round(48 * factor))
        masked(legacy, 'square').save(folder / 'ic_launcher.webp', lossless=True)
        masked(legacy, 'round').save(folder / 'ic_launcher_round.webp', lossless=True)

    write_android_vectors()
    write_ios_splash_logo()


if __name__ == '__main__':
    main()
