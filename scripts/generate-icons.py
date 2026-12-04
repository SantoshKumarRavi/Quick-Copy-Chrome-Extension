from pathlib import Path

from PIL import Image, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
SIZES = (16, 32, 48, 128)
BASE_SIZE = 128
SCALE = 4
CANVAS_SIZE = BASE_SIZE * SCALE


def scaled_box(box: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    return tuple(coordinate * SCALE for coordinate in box)


def create_icon(size: int) -> Image.Image:
    # Supersampling keeps the rounded shapes clean at Chrome's 16px toolbar size.
    mask = Image.new("L", (CANVAS_SIZE, CANVAS_SIZE), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle(
        scaled_box((2, 2, 126, 126)), radius=scaled_box((30, 30, 30, 30))[0], fill=255
    )

    background = Image.new("RGBA", (CANVAS_SIZE, CANVAS_SIZE))
    pixels = background.load()
    for y in range(CANVAS_SIZE):
        ratio = y / (CANVAS_SIZE - 1)
        top = (31, 139, 91)
        bottom = (13, 93, 63)
        color = tuple(round(a + (b - a) * ratio) for a, b in zip(top, bottom))
        for x in range(CANVAS_SIZE):
            pixels[x, y] = (*color, 255)
    background.putalpha(mask)

    draw = ImageDraw.Draw(background)
    draw.rounded_rectangle(
        scaled_box((2, 2, 126, 126)),
        radius=scaled_box((30, 30, 30, 30))[0],
        outline=(255, 255, 255, 32),
        width=2 * SCALE,
    )

    # Offset rear page suggests a saved collection; the front page stays legible small.
    draw.rounded_rectangle(
        scaled_box((29, 23, 79, 87)),
        radius=scaled_box((8, 8, 8, 8))[0],
        fill=(193, 235, 211, 255),
    )
    draw.rounded_rectangle(
        scaled_box((45, 36, 98, 105)),
        radius=scaled_box((9, 9, 9, 9))[0],
        fill=(255, 255, 255, 255),
    )

    # Small clip and text lines read as a tidy reusable note rather than a generic letter.
    draw.rounded_rectangle(
        scaled_box((61, 30, 83, 47)),
        radius=scaled_box((6, 6, 6, 6))[0],
        fill=(145, 224, 181, 255),
    )
    line_color = (37, 119, 79, 255)
    for y, right in ((62, 86), (75, 86), (88, 77)):
        draw.rounded_rectangle(
            scaled_box((59, y, right, y + 3)),
            radius=2 * SCALE,
            fill=line_color,
        )

    return background.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    icon_directory = ROOT / "icons"
    icon_directory.mkdir(exist_ok=True)
    for size in SIZES:
        create_icon(size).save(icon_directory / f"icon{size}.png", optimize=True)


if __name__ == "__main__":
    main()
