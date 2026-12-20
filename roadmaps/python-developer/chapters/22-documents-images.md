---
title: Spreadsheets, PDFs and images with OpenCV
article: Getting data out of files that were made for people
description: Reliable CSV and Excel handling, reading and creating PDFs, and image processing with Pillow and OpenCV, up to straightening a photographed receipt.
phase: 4
level: intermediate
minutes: 480
requires: [numpy-pandas]
why: Half of all business data arrives as an Excel file, a PDF or a photo. Turning those into rows is one of the most asked-for Python jobs, and it needs care more than cleverness.
objectives:
  - "Read CSV files from any source, and write ones that open properly in Excel"
  - "Fill in and read Excel workbooks from a program"
  - "Extract text from PDFs, and know when you need OCR"
  - "Prepare an image with OpenCV so that text or shapes can be found"
outcome: You can build an import for receipts, statements or forms, and it tells you which ones it couldn't read.
topics: [csv, Encodings, openpyxl, pypdf, Pillow, OpenCV, Colour spaces, Thresholds, Contours, Perspective, OCR, Tesseract, Batch processing]
related:
  - { to: "project:data-service", why: "Accept these files through an API." }
  - { to: "chapter:rag", why: "Text from PDFs is the raw material for search over your own documents." }
versions: OpenCV 5.1, Pillow 13, openpyxl 3.1 and pypdf 7
checked: 2026-12-20
exercise:
  title: From a photo to a row
  goal: "Turn photographs of ten receipts into a spreadsheet with date, shop and total, and mark the ones that need a person."
  steps:
    - "Take ten photos, some of them crooked or badly lit. Cover anything private."
    - "Find the paper's outline with OpenCV, and straighten it."
    - "Convert it to clean black and white. Save each step as an image, so that you can see what went wrong."
    - "Read the text with Tesseract through `pytesseract`, or with another OCR tool."
    - "Find the date and the total with regular expressions. If either is missing or unlikely, set a column `check` to yes."
    - "Write an Excel file with a link to each photo."
  expected: "Ten rows. Every wrong value is in a row marked for checking. An honest “don't know” is a success here."
  hints:
    - "Work on a smaller copy to find the outline, then apply the corners to the original."
    - "Adding up the line items and comparing with the total finds many misread digits."
  checklist:
    - "The program continues after an unreadable image, and reports it"
    - "You counted how many values were right before and after straightening"
    - "The spreadsheet shows amounts as numbers, not as text"
  challenge: "Let a language model with image input read the same receipts. Compare accuracy, cost and time."
---

## CSV, properly

CSV looks so simple that people split lines at the comma. Then a company called "Rao, Asha & Sons" turns up. Use the `csv` module, and decide three things explicitly: the encoding, the separator and the line endings.

```python title="csv_files.py" run
import csv
from pathlib import Path

rows = [{"name": "Rao, Asha & Sons", "note": 'said "ok"', "amount": "1200.50"},
        {"name": "Müller", "note": "line one\nline two", "amount": "80"}]

path = Path("export.csv")
with path.open("w", newline="", encoding="utf-8-sig") as file:
    writer = csv.DictWriter(file, fieldnames=["name", "note", "amount"], delimiter=";")
    writer.writeheader()
    writer.writerows(rows)

with path.open(newline="", encoding="utf-8-sig") as file:
    dialect = csv.Sniffer().sniff(file.read(200), delimiters=",;\t")
    file.seek(0)
    back = list(csv.DictReader(file, dialect=dialect))

print(dialect.delimiter, back == rows, path.read_bytes()[:3])
```
```text
; True b'\xef\xbb\xbf'
```

- **`newline=""`** leaves the line endings to the `csv` module. Without it, you get empty lines on Windows.
- **`utf-8-sig`** writes a small mark at the start. Excel needs it to show "Müller" and not "MÃ¼ller". When you read, it removes the mark if there is one.
- Excel in many European countries uses a **semicolon**, since the comma is their decimal sign.
- If UTF-8 fails with a `UnicodeDecodeError`, try `cp1252`, the older Windows encoding. Don't use `errors="ignore"`, because it deletes characters without telling you.

> [!WARNING]
> If a spreadsheet opens a cell that starts with `=`, `+`, `-` or `@`, it runs it as a formula. When you export text that users typed in, put an apostrophe in front of such values. The attack is known as **CSV injection**.

## Excel

```python title="excel.py" run
from datetime import date

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

book = Workbook()
sheet = book.active
sheet.title = "Invoices"
sheet.append(["Date", "Customer", "Amount"])
for row in [(date(2026, 12, 1), "Asha", 1200.5), (date(2026, 12, 5), "Ben", 80)]:
    sheet.append(row)
sheet["C4"] = "=SUM(C2:C3)"

for cell in sheet[1]:
    cell.font = Font(bold=True)
for cell in sheet["C"][1:]:
    cell.number_format = "#,##0.00"
sheet.freeze_panes = "A2"
sheet.column_dimensions["B"].width = 20
book.save("invoices.xlsx")

again = load_workbook("invoices.xlsx", read_only=True)["Invoices"]
print([row for row in again.iter_rows(min_row=2, values_only=True)][1:])
print(load_workbook("invoices.xlsx", data_only=True)["Invoices"]["C4"].value)
```
```text
[(datetime.datetime(2026, 12, 5, 0, 0), 'Ben', 80), (None, None, '=SUM(C2:C3)')]
None
```

The last line surprises everyone. `openpyxl` doesn't calculate. With `data_only=True` you get the result that Excel stored, and since Excel has never opened this file, there isn't one.

To read a table for analysis, `pd.read_excel(path, sheet_name=None)` gives you all sheets at once. Real files have titles above the header, merged cells and totals at the bottom. Look with your own eyes first, then use `skiprows` and `usecols`.

## PDF

A PDF describes where letters go on a page. It has no idea of paragraphs or tables. That explains most of the trouble.

```python
from pypdf import PdfReader

reader = PdfReader("statement.pdf")
for number, page in enumerate(reader.pages, start=1):
    text = page.extract_text()
    if not text.strip():
        print(f"page {number} has no text, so it's probably a scan")
```

| Task | Tool |
|---|---|
| Text, splitting, joining | `pypdf` |
| Tables, positions of words | `pdfplumber` |
| Speed, rendering pages as images | `PyMuPDF`. Check its licence for commercial use |
| Scanned pages | Render as an image, then OCR |
| Creating PDFs | WeasyPrint, from HTML and CSS |

For forms from one sender, the same position on the page always holds the same field. For many different layouts, a language model with structured output is often the better tool, as long as you check the result.

## Images are arrays

An image is a NumPy array of height × width × colours, with values from 0 to 255. So everything from [the last chapter](chapter:numpy-pandas) works on it.

**Pillow** is for everyday tasks: opening, resizing, cropping, converting, writing text on a picture. **OpenCV** is for finding things in a picture.

```python title="images.py" run
import cv2
import numpy as np
from PIL import Image, ImageOps

photo = Image.new("RGB", (4000, 3000), (30, 90, 160))
photo = ImageOps.exif_transpose(photo)       # phones store the rotation separately
photo.thumbnail((800, 800))                  # keeps the proportions
photo.save("small.webp", quality=80)
print(photo.size)

image = cv2.imread("small.webp")
print(image.shape, image.dtype)
print("OpenCV's order is blue, green, red:", [round(int(v), -1) for v in image[0, 0]])
print(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY).shape, cv2.imread("missing.png"))
```
```text
(800, 600)
(600, 800, 3) uint8
OpenCV's order is blue, green, red: [160, 90, 30]
(600, 800) None
```

Two traps in five lines. OpenCV uses the order **BGR**, so a picture looks blue where it should be orange when you pass it to another library without converting. And `imread` doesn't raise an error for a missing file. It returns `None`, and the error appears three lines later.

## Finding a receipt in a photo

We'll draw a crooked receipt, so that the example runs anywhere, and then find it and straighten it. The steps are the same for a real photo.

```flow LR "Each step makes the next one easier"
a[Photo] -> b[Grey and blurred|less noise]
b -> c*[Black and white|threshold]
c -> d[Contours|find the largest shape with 4 corners]
d -> e+[Straightened|ready for OCR]
```

```python title="receipt.py" run
import cv2
import numpy as np


def fake_photo() -> np.ndarray:
    photo = np.full((600, 800, 3), 70, np.uint8)                      # a dark table
    corners = np.array([[250, 60], [560, 120], [480, 540], [170, 480]])
    cv2.fillPoly(photo, [corners], (235, 240, 240))                  # pale paper, turned a little
    noise = np.random.default_rng(1).normal(0, 8, photo.shape)
    return np.clip(photo + noise, 0, 255).astype(np.uint8)


def order_corners(points: np.ndarray) -> np.ndarray:
    """Top left, top right, bottom right, bottom left."""
    total, difference = points.sum(axis=1), np.diff(points, axis=1).ravel()
    return np.array([points[total.argmin()], points[difference.argmin()], points[total.argmax()], points[difference.argmax()]], dtype=np.float32)


def find_paper(photo: np.ndarray) -> np.ndarray | None:
    grey = cv2.GaussianBlur(cv2.cvtColor(photo, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    if grey.std() < 10:
        return None                                                  # nothing stands out from the background
    _, mask = cv2.threshold(grey, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for contour in sorted(contours, key=cv2.contourArea, reverse=True)[:3]:
        outline = cv2.approxPolyDP(contour, 0.02 * cv2.arcLength(contour, True), True)
        if len(outline) == 4 and cv2.contourArea(outline) > 0.1 * mask.size:
            return order_corners(outline.reshape(4, 2))
    return None                                                      # better than a wrong guess


def straighten(photo: np.ndarray, corners: np.ndarray) -> np.ndarray:
    top_left, top_right, _, bottom_left = corners
    width, height = int(np.linalg.norm(top_right - top_left)), int(np.linalg.norm(bottom_left - top_left))
    target = np.array([[0, 0], [width, 0], [width, height], [0, height]], dtype=np.float32)
    return cv2.warpPerspective(photo, cv2.getPerspectiveTransform(corners, target), (width, height))


photo = fake_photo()
corners = find_paper(photo)
assert corners is not None
real = np.array([[250, 60], [560, 120], [480, 540], [170, 480]])
print("largest error in a corner:", "under 5 pixels" if np.abs(corners - real).max() < 5 else "too large")

flat = straighten(photo, corners)
print("mostly paper now:", flat.mean() > 220, "| nothing found on an empty table:", find_paper(np.full((600, 800, 3), 70, np.uint8)) is None)
```
```text
largest error in a corner: under 5 pixels
mostly paper now: True | nothing found on an empty table: True
```

The important functions, in plain words:

- **`GaussianBlur`** removes small speckles, which would otherwise become a thousand tiny shapes.
- **`threshold` with Otsu** chooses the border between dark and light by itself. It always finds one, even in an empty picture, hence the check for contrast in the line before. If one side of the photo is in shadow, `adaptiveThreshold` decides for each region separately.
- **`findContours`** gives you the outlines of all the shapes.
- **`approxPolyDP`** simplifies an outline. If four points remain, it's probably a sheet of paper.
- **`warpPerspective`** pulls those four points into a rectangle.

Save the picture after every step while you develop. You can't debug image processing by reading numbers.

## Reading the text

**OCR** turns pixels into characters. Tesseract is free and runs on your own machine. Install it with `apt` or `brew`, then call `pytesseract.image_to_string(flat, lang="eng")`. It works well with straight, sharp, high-contrast text, and that's why the steps above matter more than its settings. Cloud services such as AWS Textract are better with tables and handwriting. They cost money per page, and your documents leave your systems.

Never trust the output without a check. An 8 becomes a 3, and nothing looks wrong. Use what you know: the total has to equal the sum, the date has to be in the past, an IBAN has check digits.

## Where OpenCV ends

Finding edges, colours, shapes, codes (`cv2.QRCodeDetector`) and movement works with these classic methods, quickly and without training data. "Is there a dog in this picture?" needs a trained model, usually an existing one such as YOLO or a vision model through an API. Use the simple method if it's enough. It's easier to explain and runs on a cheap computer.

Think about people, too. Face recognition is biometric data, and laws such as the GDPR and the EU's AI Act restrict it heavily.

## Common mistakes

- **No list of failures.** An import that reports "98 of 100 done" without naming the other two isn't finished.
- **Loading 5,000 photos into memory.** Work through them one at a time, or with a process pool.
- **Settings tuned on one picture.** Collect 20 different ones, and measure how many work.
- **Trusting uploaded files.** Check the size and the real type, set a limit for the number of pixels, and never use the sender's file name as a path.

## Summary

- With CSV, be explicit about encoding and separator.
- `openpyxl` reads and writes workbooks, but doesn't calculate.
- A PDF without text is a picture. It needs OCR.
- Prepare the image well, check the result against what you know, and say when you don't know.

## References

- [`csv`](https://docs.python.org/3/library/csv.html) and [openpyxl](https://openpyxl.readthedocs.io/en/stable/)
- [pypdf](https://pypdf.readthedocs.io/en/stable/) and [Pillow](https://pillow.readthedocs.io/en/stable/)
- [OpenCV-Python tutorials](https://docs.opencv.org/4.x/d6/d00/tutorial_py_root.html)
- [Tesseract documentation](https://tesseract-ocr.github.io/)
