# File Format

[한국어](File%20Format.ko.md)

## Contents

1. Overview
2. File Structure
3. Boxes
4. Lines
5. Convention Notation and File Fields
6. Editing a File Open in the Editor
7. Earlier Versions
8. Example

## 1. Overview

A Twin Turbo Diagrams file is a JSON file that records the boxes, containment and lines of a diagram so that people and agents can read them as they are.

- Overview: The editor records the positions of boxes and lines, containment, connections, memos and links, and does not interpret what they mean.
- Purpose: To let an agent read this file together with the [Rack](../guidelines/blackthunder-conventions/conventions/03.1.%20Rack.md) and [Twin Turbo Composition (TTC)](../guidelines/blackthunder-conventions/conventions/03.2.%20Twin%20Turbo%20Composition%20%28TTC%29.md) conventions and interpret the composition and relationships.
- Implementation: Containment is stated as a nested tree and arrow connections as box ids, and every coordinate is recorded as an absolute coordinate in one shared frame.

The file extension is `.ttd` and the encoding is UTF-8. For example, `class.ttd` is a JSON file that can be read and edited in a text editor.

## 2. File Structure

| Field | Type | Description |
| --- | --- | --- |
| `about` | String | An English sentence that tells people and agents who open the file what it is, with the address of the repository that describes the editor and the format. The editor ignores this field when reading, and on every save writes it again as the same sentence as in the example in section 8. A file without this field reads the same. |
| `format` | String | Always `"twin-turbo-diagrams"`. |
| `version` | Number | The version of the file format. Currently `11`. |
| `summary` | String | The summary of the memo attached to the whole file: a few words on what the file shows. It is written and recorded the same way as the `summary` of a box in section 3. Omitted when empty. |
| `detail` | String | The detail of the memo attached to the whole file, which explains the file at length. It is written and recorded the same way as `summary`. Omitted when empty. |
| `pages` | Array of pages | The pages of the document, in the order of the editor's tabs. There is at least one page. |

Each page is a separate canvas. The editor shows one page at a time and switches pages with the tabs at the bottom of the window.

| Field | Type | Description |
| --- | --- | --- |
| `id` | String | An identifier that differs for each page in the file. |
| `name` | String | The page name shown on the tab. |
| `paper` | Object | Paper settings brought in from draw.io. Omitted when there are none. |
| `nodes` | Array of boxes | The top-level boxes of the page, which no other box contains. |
| `lines` | Array of lines | Every line and arrow on the page. |

Box and line ids are unique only within a page. Another page may have the same ids, so look up boxes and lines within the same page. Duplicating a page duplicates the ids of its boxes and lines as they are.

Coordinates are in pixels. The origin is the top left of the page canvas; x grows to the right and y grows downward. Every coordinate of the boxes and lines on a page uses this single frame, so the coordinates of elements in different boxes can be compared directly. Coordinates on different pages are not compared with each other.

The editor aligns the origin when the user opens a file. On each page without `paper`, it moves the whole content so that the top left of the bounds enclosing every box and line route lies 40 pixels from the origin both horizontally and vertically. The amount moved is a multiple of 10 pixels, so content that is off the grid starts between 40 and 50 pixels. A page with `paper` is not moved, because its paper starts at the origin. Origin alignment works like an ordinary edit: it can be undone, and it is saved automatically in a file that has been saved before. When the editor reads again a file that another program changed, it does not align the origin.

### 2-1. Optional Paper Settings

The canvas of a `.ttd` has no default paper size or edge. `paper` is an optional field that keeps the original paper settings for exporting back to draw.io. It may be omitted, and it does not affect the zoom or the layout area of the editing view.

| Field | Type | Description |
| --- | --- | --- |
| `width`, `height` | Positive number | The width and height of the paper, in pixels. |
| `scale` | Positive number | The paper scale in draw.io. |
| `visible` | Boolean | Whether draw.io shows the page edges. |

Exporting to a draw.io file makes one draw.io page for each page of the `.ttd`, in the same order and with the same names. For a page without `paper`, only the exported copy gets a margin of 60 pixels on every side around the bounds of the page's boxes and line routes. An empty page uses A4 portrait paper. The copy also records the coordinate offset and the paper size that was chosen automatically. When the copy is imported again, the offset is reversed, and `paper` is omitted if the paper settings are unchanged.

## 3. Boxes

| Field | Type | Description |
| --- | --- | --- |
| `id` | String | A unique value that identifies the box within its page. |
| `type` | String | `"box"` for a box, `"ellipse"` for an ellipse, `"diamond"` for a diamond, `"arrow"` for a block arrow, `"text"` for a text, `"image"` for a picture, `"start"` for a start mark, `"end"` for an end mark, or `"choice"` for a choice mark. A titled box is a `"box"` whose first row is a title row. For the three marks, see 3-5, for a picture, 3-6, for an ellipse or a diamond, 3-7, and for a block arrow, 3-8. |
| `cell` | `[row, column]` | When the parent box has several cells, the cell that this box is in, given by the row and column where the cell starts. |
| `text` | String | The text of a box with one cell. Line breaks are `\n`. |
| `x`, `y`, `width`, `height` | Number | The coordinates of the top left of the box, and its size. |
| `arrow` | Object | The angle and shape of a block arrow. Omitted when it points right in the default shape. Used only on `"arrow"`. See 3-8. |
| `fixedSize` | `true` | Marks a text whose size the user set. Used only on `"text"`. See 3-4. |
| `columns` | Array of numbers | The widths of the columns, from the left. Omitted when there is one column. |
| `rows` | Array of numbers | The heights of the rows, from the top. Omitted when there is one row. |
| `cells` | Array of cells | The cells of a box with several cells. See 3-1. |
| `bold` | `true` | Shows all the text of a box with one cell in bold. Without it, the text has normal weight. |
| `italic` | `true` | Shows all the text of a box with one cell in italics. |
| `underline` | `true` | Underlines all the text of a box with one cell. |
| `runs` | Array of runs | When a style applies to only part of the text of a box with one cell, the text divided into runs of the same style. See 3-4. |
| `textColor` | String | The color of all the text of a box with one cell. See 3-4. |
| `align` | String | The horizontal alignment of the text of a box with one cell. See 3-4. |
| `verticalAlign` | String | The vertical alignment of the text of a box with one cell. See 3-4. |
| `fontSize` | Positive number | The font size of a box with one cell. See 3-4. |
| `lineSpacing` | Positive number | The line spacing of a box with one cell. See 3-4. |
| `paddingX`, `paddingY` | Number | The padding that a box with one cell keeps. Their values work the same as the `paddingX` and `paddingY` of a cell. Used only on `"box"`. |
| `dashed` | `true` | Draws the border of a box with one cell dashed. |
| `fill` | String | The background color of a box with one cell: a color in the form `"#rrggbb"`, or `"none"` when there is no background. |
| `image` | String | The file path of a picture, or of the picture in a box with one cell. See 3-6. |
| `imageFit` | String | How the picture fills the cell of a box with one cell. See 3-6. |
| `summary` | String | The summary of the memo attached to the box: a few words on what the box is. It may be written in Markdown. The editor shows it formatted, including GitHub tables, task lists and strikethrough, and shows line breaks as written. The file records the source text as it is. |
| `detail` | String | The detail of the memo attached to the box, which explains the box at length. It is written and recorded the same way as `summary`. |
| `link` | String | The link attached to the box. It follows the link formats below. |
| `children` | Array of boxes | The boxes that this box contains. |

Optional fields (`cell`, `text`, `fixedSize`, `arrow`, `columns`, `rows`, `cells`, `bold`, `italic`, `underline`, `runs`, `textColor`, `align`, `verticalAlign`, `fontSize`, `lineSpacing`, `paddingX`, `paddingY`, `dashed`, `fill`, `image`, `imageFit`, `summary`, `detail`, `link`, `children`) are omitted when they have no value or have the default value. A box with several cells does not write `text`, `bold`, `italic`, `underline`, `runs`, `textColor`, `align`, `verticalAlign`, `fontSize`, `lineSpacing`, `paddingX`, `paddingY`, `dashed`, `fill`, `image` and `imageFit` on the box, but records them for each cell. If a box with several cells has `dashed`, all of its cells are read as dashed. A box has one summary, one detail and one link, even when it has several cells. The default background color is white, `"#ffffff"`, for a box, an ellipse and a diamond, and `"none"` for a text. In this document, what is said of a box with one cell also applies to an ellipse and a diamond.

### 3-1. Cells

A box is a grid of cells divided by horizontal and vertical lines. A box with one cell omits `columns`, `rows` and `cells`, and writes its text and formatting in the fields of the box. A box with several cells sets its grid with `columns` and `rows`, and lists its cells in `cells` from the top row down, and from left to right within a row.

| Field | Type | Description |
| --- | --- | --- |
| `row`, `column` | Integer | The row and column where the cell starts, counted from 0. |
| `rowSpan`, `columnSpan` | Integer | The number of rows and columns that a merged cell takes up. Omitted when 1. |
| `text` | String | The text of the cell. Omitted when empty. |
| `bold`, `italic`, `underline` | `true` | Shows all the text of the cell in bold or italics, or underlines it. |
| `runs` | Array of runs | When a style applies to only part of the text of the cell, the text divided into runs of the same style. See 3-4. |
| `textColor` | String | The color of all the text of the cell. See 3-4. |
| `align` | String | The horizontal alignment of the text of the cell. See 3-4. |
| `verticalAlign` | String | The vertical alignment of the text of the cell. See 3-4. |
| `fontSize` | Positive number | The font size of the cell. See 3-4. |
| `lineSpacing` | Positive number | The line spacing of the cell. See 3-4. |
| `paddingX`, `paddingY` | Number | The space that the cell keeps to the boxes in it, at the left and right and at the top and bottom, from 0 to 200 pixels. The editor shows 10 pixels as one step. A direction without a set space is omitted. |
| `dashed` | `true` | Draws the border of the cell dashed. |
| `fill` | String | The background color of the cell. Its form and default value are the same as for the `fill` of a box. |
| `image` | String | The file path of the picture in the cell. See 3-6. |
| `imageFit` | String | How the picture fills the cell. See 3-6. |

A border between cells is drawn dashed only when the cells on both sides are dashed, and solid between a dashed cell and a solid one. The outer border of the box follows the cells that touch each side.

The sum of `columns` equals `width`, and the sum of `rows` equals `height`. The editor calculates the size of the last column and row again from the size of the box. `cells` must fill every place in the grid without gaps or overlaps, and the editor does not open a file where they do not. The editor keeps every column and row at least 20 pixels.

A titled box is a box whose first row is 30 pixels high and taken up entirely by one cell. That cell is called the title row, and the cells below it the body cells. A titled box without body cells is the same as a box with one cell. The editor shows the text of the first cell that has text as the name of the box.

From the top of a box down, consecutive rows that are no higher than 30 pixels and are each taken up across the whole width of the box by one cell are called name rows, as long as that cell has text and contains no boxes. When there are several name rows, the last one is the name of the box itself, and the name rows above it are the names of what is placed on top of the box with no gap. A title drawn separately in draw.io can be lower than 30 pixels.

### 3-2. Containment

A box in `children` is contained in its parent box. Containment is set when the user drops a box onto another box, and it is defined by `children`, not by coordinates. In a parent with several cells, the child's `cell` is the cell that the child is in. If `cell` is missing, or no cell starts at that position, the child is taken to be in the cell where its center lies.

The editor keeps a contained box inside its cell, at least 10 pixels from the cell borders and the parent's border. In a direction where the cell has `paddingX` or `paddingY`, it fits the size of the cell to the children so that they lie exactly that far away. If an edit of the file changed the distance, the editor fits the cell at its first edit. Moving or enlarging a child pushes the cell borders out, moves the children of the cells beyond those borders along, and grows the parent box. Files saved earlier may not follow this, however, so do not guess containment from coordinates alone.

The order of `children` is the drawing order. A later box is drawn over an earlier one.

### 3-3. Link Formats

| Format | Example | Meaning |
| --- | --- | --- |
| A box id after `#` | `#3cdec8860f` | A box on the same page. If there is none on the same page, the box on the first page that has a box with that id |
| Starts with `http:`, `https:`, `mailto:` or `obsidian:` | `https://example.com` | An external address |
| Any other string | `../docs/Player.md` | A file path. A relative path is relative to the folder of the diagram file. |

### 3-4. Text Style

`bold`, `italic`, `underline` and `textColor` are styles applied to all the text of a cell. `textColor` is a color in the form `"#rrggbb"`, and is omitted when it is the default text color `"#111111"`. When a style applies to only part of the text, `runs` divides the text into runs of the same style and lists them from the beginning.

| Field | Type | Description |
| --- | --- | --- |
| `text` | String | The text of the run. Line breaks are `\n`. |
| `bold`, `italic`, `underline` | `true` | Shows the text of the run in bold or italics, or underlines it. |
| `textColor` | String | The text color of the run. Omitted when it is the default text color. |

- Joining the `text` of the runs in order gives the `text` of the cell. Neighboring runs have different styles.
- The cell's `bold`, `italic` and `underline` are recorded only when every run has that style. For example, if only part of a name is bold, the cell has no `bold`. The cell's `textColor` is likewise recorded only when every run has the same color.
- When all the text has the same style, `runs` is omitted.
- A line break shows no style, and a space shows only an underline and its color, so the editor matches the styles that do not show to the characters around them. When the characters before and after differ in style, a line break takes the style of the line before it, and a space keeps its own style.
- If the joined text of the runs differs from `text`, the editor ignores `runs` and applies the cell's styles to all the text. A file in which only `text` was changed still opens, but to keep the style of part of the text, change `runs` as well.

The font size and layout of the text apply to the whole cell.

| Field | Value | Default |
| --- | --- | --- |
| `align` | Horizontal alignment: one of `"left"`, `"center"` and `"right"`. | `"center"` for a box, an ellipse, a diamond and a block arrow, `"left"` for a text |
| `verticalAlign` | Vertical alignment: one of `"top"`, `"middle"` and `"bottom"`. | `"middle"` |
| `fontSize` | The font size, in pixels. | `14` |
| `lineSpacing` | The height of a line as a percentage of the default line height. The default line height is 20/14 of the font size, which is 20 pixels for 14-pixel text. With 14-pixel text, `150` gives 30 pixels. | `100` |

Fields with their default value are omitted. Boxes, titled boxes, ellipses, diamonds and block arrows made in the editor have a font size of 12 pixels, so each of their cells records `fontSize` as `12`, while a new text is 14 pixels and omits it. A cell without `fontSize` is read as 14 pixels, whatever its kind.

When the text overflows the height of its cell, the editor narrows the line spacing on screen only, down to the font size, so that as little as possible is cut off, and leaves `lineSpacing` in the file unchanged. Lines that still do not fit are hidden, but if the text is too large for even one line to fit, the first line is shown whole, beyond the cell. A text without an outline shows every line and hides none.

The size of a text follows its text, so changing the text, font size or line spacing in the editor changes the size of the text too. Its `x` then changes as well when `align` is `"center"` or `"right"`, so that its middle or right edge stays in place. A text whose size the user set by dragging a handle records `fixedSize` as `true`. Such a text keeps its `width` when its text changes, wrapping lines to that width, and its `height` follows the number of lines. If `height` is larger than the text needs, it grows only when the text overflows.

The cell below shows only `hp` in bold red, and places its text at the top left of the cell.

```json
{
  "row": 1,
  "column": 0,
  "text": "hp: int",
  "runs": [
    {
      "text": "hp",
      "bold": true,
      "textColor": "#dc2626"
    },
    {
      "text": ": int"
    }
  ],
  "align": "left",
  "verticalAlign": "top"
}
```

### 3-5. Start, End and Choice Marks

`"start"`, `"end"` and `"choice"` show where the flow of a drawing starts, ends and branches on a condition, as in a state diagram. `"start"` is drawn as a filled circle, `"end"` as a filled circle inside a ring, and `"choice"` as a hollow diamond. The conditions of a choice are written in the `label` of the lines attached to it.

```json
{
  "id": "start",
  "type": "start",
  "x": 40,
  "y": 140,
  "width": 20,
  "height": 20
}
```

- Like a box, a mark has an `id`, a position and size, `cell`, `summary`, `detail` and `link`. It has no text, cells or background, so those fields are not written, and are ignored if a file has them.
- A mark made in the editor is 20 by 20 pixels, and the editor does not change its size. Without `width` and `height`, a mark is read as 20 pixels.
- A mark can be inside a box, but it contains no other boxes.
- Its connection points are the middles of its four sides, which are the corners of the diamond. The `fromCell` and `toCell` of its lines are always `[0, 0]`, and an end whose side is chosen automatically also attaches only to the middle of a side. `fromPosition` and `toPosition` are not used.

### 3-6. Pictures

A picture is not stored inside the `.ttd`. The path in `image` points to a file of its own. The path is relative to the folder of the diagram file and separated with `/`. An agent opens the file at this path when it needs what the picture shows.

```json
{
  "id": "login",
  "type": "image",
  "image": "class.images/login.png",
  "x": 40,
  "y": 200,
  "width": 320,
  "height": 180
}
```

- An `"image"` is a picture placed on its own. Like a box, it has an `id`, a position and size, `cell`, `summary`, `detail` and `link`, can be inside a box, and takes lines on its four sides. It has no text, cells or background, and contains no other boxes. When the proportions of the picture differ from those of `width` and `height`, the whole picture is drawn inside them, in the middle. Without `width` and `height`, it is read as 160 by 120 pixels.
- The `image` of a `"box"` is a picture in a cell. It is drawn over the background color, and the text and the boxes inside are drawn over the picture.
- `imageFit` is used only for a picture in a cell: `"contain"` fits the whole picture inside the cell, and `"cover"` fills the whole cell and cuts the edges that do not fit. The default is `"contain"`, which is omitted.
- PNG, JPEG, GIF, WebP, AVIF, BMP and SVG files are read, with the extensions `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, `.bmp` and `.svg`. Absolute paths and network paths are not read. A picture that cannot be read shows its path in its place.

Adding a picture in the editor copies its file into an `.images` folder next to the diagram file. For example, the pictures of `class.ttd` go into `class.images`. A picture that is already in the folder of the diagram file, or in a folder inside it, is not copied, and the diagram points to that file. Deleting a picture from the diagram does not delete its file. An agent can add a picture by putting its file in the folder of the diagram file and writing the relative path in `image`.

### 3-7. Ellipses and Diamonds

`"ellipse"` and `"diamond"` are an ellipse and a diamond with text. In an ERD drawn in Chen's notation, an entity is a `"box"`, an attribute an `"ellipse"` and a relationship a `"diamond"`. The editor records only the shapes and does not interpret this meaning.

```json
{
  "id": "member-id",
  "type": "ellipse",
  "text": "Member Id",
  "x": 40,
  "y": 70,
  "width": 110,
  "height": 50,
  "underline": true,
  "fontSize": 12
}
```

- Like a box with one cell, it has `text` and text styles, `dashed`, `fill`, `summary`, `detail` and `link`, and can be inside a box. It is not divided into cells, holds no picture and contains no other boxes, so `columns`, `rows`, `cells` and `image` are not written, and are ignored if a file has them.
- Its outline is drawn to fit the rectangle given by `x`, `y`, `width` and `height`. Without `width` and `height`, it is read as 120 by 60 pixels.
- Its text wraps to the width of this rectangle. A long text may cross the outline near the corners of the rectangle.
- Its connection points are the middles of its four sides, which are the corners of the diamond. The `fromCell` and `toCell` of its lines are always `[0, 0]`, and `fromPosition` and `toPosition` are not used. An end whose side is chosen automatically also attaches to the middle of a side, but on a straight line, described in section 4, it attaches anywhere on the outline.

### 3-8. Block Arrows

`"arrow"` is a thick arrow with text. An arrow that connects boxes is not this shape but a line, described in section 4.

```json
{
  "id": "next-step",
  "type": "arrow",
  "text": "Next",
  "x": 193,
  "y": 34,
  "width": 134,
  "height": 112,
  "arrow": {
    "rotation": 30,
    "length": 120,
    "breadth": 60,
    "head": 80,
    "shaft": 40
  },
  "fontSize": 12
}
```

| Field of `arrow` | Type | Description |
| --- | --- | --- |
| `rotation` | Number | Degrees clockwise from an arrow that points right. 90 points down, 180 left and 270 up. Omitted when 0. |
| `length`, `breadth` | Number | The size along the way that the arrow points, and the size across it. Used only when `rotation` is no multiple of 90. |
| `head` | Number | The length of the head, as a percentage of the breadth. When omitted, half of the smaller of the length and the breadth. |
| `shaft` | Number | The thickness of the shaft, as a percentage of the breadth. Omitted when 60. |

- Its other fields, and the way it goes inside boxes, are the same as for the ellipse in 3-7. Without `width` and `height`, it is read as 120 by 60 pixels.
- `x`, `y`, `width` and `height` give the rectangle around the turned arrow. When `rotation` is a multiple of 90, the length and the breadth are read from this rectangle, so swap `width` and `height` as well when turning a horizontal arrow upright.
- At other angles, the editor keeps the middle of the rectangle when it reads the file and works out the rectangle again from `length` and `breadth`, so an agent does not have to calculate the size around the arrow. Without `length` or `breadth`, `width` and `height` are read as the length and the breadth.
- Its text stays horizontal when the arrow turns. The text of an arrow that points up or down wraps to the width of the shaft, and other texts to the width of the rectangle.
- Its connection points are its tip, the middle of its tail and the middles of its two sides. `fromSide` and `toSide` name the sides as seen on screen, not relative to the way that the arrow points. On a slanted arrow, each connection point takes the side that it faces most.

## 4. Lines

| Field | Type | Description |
| --- | --- | --- |
| `id` | String | A unique value that identifies the line within its page. |
| `from` | String | The id of the box that the start point is connected to. Omitted when it is not connected. |
| `fromCell` | `[row, column]` | The cell of the `from` box that the start point is attached to, given by the cell's `row` and `column`. Always recorded when there is a `from`. |
| `fromSide` | String | The side that the start point is fixed to: one of `"top"`, `"right"`, `"bottom"` and `"left"`, being a side of the box that the `fromCell` cell lies on. Omitted when the side is chosen automatically. |
| `fromPosition` | Number | The place on the `fromSide` side where the start point is attached: the distance in pixels from the left or top end of the part of the side that the `fromCell` cell takes up. Omitted when the point is in the middle of that part. |
| `to` | String | The id of the box that the end point is connected to. Omitted when it is not connected. |
| `toCell` | `[row, column]` | The cell of the `to` box that the end point is attached to. Its value works the same as `fromCell`. |
| `toSide` | String | The side that the end point is fixed to. Its value works the same as `fromSide`. |
| `toPosition` | Number | The place on the `toSide` side where the end point is attached. Its value works the same as `fromPosition`. |
| `label` | String | The text at the middle of the line. Line breaks are `\n`. Omitted when there is no text. |
| `startLabel`, `endLabel` | String | The texts beside the start point and the end point. Their values work the same as `label`. |
| `labelOffset`, `startLabelOffset`, `endLabelOffset` | `[x, y]` | How far a label that the user dragged is from the place chosen automatically. Omitted when the label is in that place. |
| `startMarker` | String | The marker at the start point. One of the end markers below. |
| `endMarker` | String | The marker at the end point. One of the end markers below. |
| `markerSize` | Number | The size of the end markers at both ends, as a percentage of the default size. Omitted when 100. |
| `dashed` | `true` | Draws the line dashed. |
| `double` | `true` | Draws the line as two parallel strokes. `points` runs in the middle between them. It can be used together with `dashed`. |
| `color` | String | The color of the line and its end markers, in the form `"#rrggbb"`. Omitted when it is the default color `"#111111"`. |
| `straight` | `true` | Joins the two ends directly without bending. When omitted, the line bends at right angles. |
| `summary` | String | The summary of the memo attached to the line: a few words on what the line stands for. It is written and recorded the same way as the `summary` of a box in chapter 3. Omitted when empty. |
| `detail` | String | The detail of the memo attached to the line, which explains the line at length. It is written and recorded the same way as `summary`. Omitted when empty. |
| `manualRoute` | `true` | `points` is a route that the user set by moving segments, so it is kept instead of the automatic route. Omitted for an automatic route. |
| `points` | Array of `[x, y]` | The route drawn on screen. The first point is the start point, and the last point is the end point. |

| End marker | Appearance |
| --- | --- |
| `"none"` | No marker |
| `"arrow"` | Open V-shaped arrowhead |
| `"triangle"`, `"hollow-triangle"` | Filled triangle, hollow triangle |
| `"diamond"`, `"hollow-diamond"` | Filled diamond, hollow diamond |
| `"circle"`, `"hollow-circle"` | Filled circle, hollow circle |
| `"one"` | One bar. It means one. |
| `"exactly-one"` | Two bars. It means exactly one. |
| `"many"` | A crow's foot. It means many. |
| `"zero-or-one"` | A circle and a bar. It means zero or one. |
| `"one-or-many"` | A bar and a crow's foot. It means one or many. |
| `"zero-or-many"` | A circle and a crow's foot. It means zero or many. |

An end marker is drawn with its tip on the point of its end, facing the direction in which the line leaves through that end. For example, a line whose `endMarker` is `"arrow"` is an arrow pointing at the last point of `points`. For an end connected to a box, the editor calculates the route again from the positions of the box and its cells, so when a file is opened, the coordinates of that end in `points` are used only when a cell has to be chosen, as described below. The coordinates of an unconnected end are kept as they are in the first or last point of `points`.

The labels of a line are 12-pixel text in the color of the line, and have no style of their own. Their places follow from `points` and the end markers, so the file keeps only the difference from the place chosen automatically. Write the condition of a transition in a state diagram in `label`, and UML multiplicities in `startLabel` and `endLabel`. In an ERD, the end markers from `"one"` to `"zero-or-many"` show how many take part in a relationship, and each tells how many of the box that it touches take part. Explanations too long for a label go in `summary` and `detail`.

- `label` stands at the middle of the longest segment: above a horizontal segment, or to the right of a vertical one. When segments are equally long, the one nearer to the start point is used. On a line whose `from` and `to` are the same, it stands on the outer side, away from the box.
- `startLabel` and `endLabel` stand right beside their end points: above the segment that touches the end when it is horizontal, or to its right when it is vertical.
- There are 4 pixels between a label and its line, and a label beside an end marker stands farther away, so that it does not overlap the marker.

Line ends attach to the cells of a box. Lines attach only to outer cells, which lie along the edge of the box, and never to inner cells that touch no side of the box. An outer cell has one connection point on each side of the box that it lies on, in the middle of the part of that side that the cell takes up. A fixed end can also attach to another place on that part instead of the connection point. For example, a box of three stacked name rows has connection points on the left and right sides of each row, on the top side of the first row and on the bottom side of the last row. A box with one cell has connection points in the middle of its four sides.

If `fromCell` is missing, points to a cell that is not an outer cell, or points to a cell that does not lie on the side given by `fromSide`, the editor chooses the cell of the start point from the first point of `points`. With a fixed side, it chooses the cell on that side nearest to the first point; otherwise it chooses the outer cell under the first point, or the nearest outer cell. When the distances are equal, it prefers the upper row and then the left column. `toCell` is chosen the same way from the last point of `points`.

The route of an arrow between two boxes is determined by the relative position of the boxes and the cells at its two ends.

- When the two boxes are apart vertically, the route joins the bottom side of one to the top side of the other vertically. If the horizontal ranges of the two cells overlap, it is a straight line through the middle of the overlap.
- When the two boxes are apart horizontally, the route joins their facing sides horizontally. If the vertical ranges of the two cells overlap, it is a straight line through the middle of the overlap.
- If the ranges of the two cells do not overlap, the route leaves from the middle of the part of the side that each cell takes up, and joins them with one bend along the axis on which the boxes are farther apart.
- If a cell does not lie on the side that faces the other box, the route leaves from another side that the cell lies on and goes around the two boxes.

A line with `straight` joins its two ends directly. An end whose side is chosen automatically heads from the middle of its cell for the other end and starts where it meets the outline, and a fixed end starts at its fixed place. The line heads for the place of the other end when that end is fixed, and for the middle of its cell otherwise. If it would leave its cell toward the inside of the box, it starts from the middle of a side that the cell lies on, the one nearest to the other end. A line whose `from` and `to` are the same goes around as described below even with `straight`.

A line whose `from` and `to` are the same leaves the box and comes back to it. It goes around between two different connection points, 20 pixels away from the box and bending at right angles, and an end whose side is chosen automatically chooses the side that gives a short route with few bends. When the ends are fixed to two different places on the same side, the line goes around between them in the same way. When both ends are fixed to the same place, the line leaves from that point and comes back beside it on the same side.

An end with `fromSide` or `toSide` stays in the middle of the part of the side that its cell takes up, wherever the box moves. With `fromPosition` or `toPosition`, it stays at that place instead of the middle. The route then leaves the fixed side at a right angle, and bends at right angles to go around the two boxes without crossing them. If only one end is fixed, the other end chooses, among the sides that its cell lies on, the side that gives the shortest route with the fewest bends.

A line end dropped on a side in the editor attaches at a place on the 10-pixel grid of the canvas. For example, an end attached at 60 across on the top side of a box whose `x` is 50 has a `toPosition` of `10`. A file can also hold values off the grid. A value closer than 10 pixels to a corner of the cell, or outside the part of the side, is read as the nearest place 10 pixels away from the corner, and as the middle when the part is shorter than 20 pixels. When a box or a cell changes size in the editor, the value changes so that the end stays where it is on the canvas. When a box is scaled in proportion, the value stays the same and the end follows its cell.

When rows or columns are inserted into or deleted from a box, or cells are merged or split, line ends follow their cells. When its cell is deleted, an end moves to the neighboring cell, and when its cell is merged into another, to the merged cell. If the cell it followed is no longer an outer cell or no longer lies on the fixed side, a fixed end moves to the cell that takes up the same position on that side, and an end whose side is chosen automatically moves to the nearest outer cell.

A line with `manualRoute` is drawn along `points` as they are, and every segment is horizontal or vertical. When a box moves, the middle segments stay where they are and only the end segments follow the box. An end on a fixed side stays at its place on that side, an end whose side is chosen automatically slides with its end segment along the part of the side that its cell takes up, and an unconnected end stays where it is. If the box moves past a middle segment so that an end segment would have to turn back into the box, the automatic route is drawn for as long as that lasts, and `manualRoute` is not recorded. Moving both connected boxes together moves the whole route with them. Dragging a line end to connect it again returns the line to the automatic route. A line with `straight` does not write `manualRoute`, and `manualRoute` is ignored if a file has both.

## 5. Convention Notation and File Fields

The Rack and TTC conventions give meaning through the shapes of a drawing. The table below lists where in the file each shape that the conventions describe can be found. For what each shape means, see the convention documents.

| Shape in the conventions | Where to find it in the file |
| --- | --- |
| A card with a title area and a body | A `"box"` with body cells below its name rows. A card with only a title is a `"box"` with one cell. |
| An inner card inside a card | A `"box"` in the card's `children` |
| The left and right areas of a card body | The column of the body cell that the `cell` of a contained box points to |
| A value written directly in a card body | A `"text"` in the card's `children`, or the `text` of a body cell |
| An arrow and its direction | The `from`, `to` and `points` of a line whose `endMarker` is `"arrow"` |
| The name row or body cell that an arrow connects to | The `fromCell` and `toCell` of the line |
| An arrow inside or outside a card | Whether the `from` and `to` boxes have the same card as their parent |
| A card attached below another without a gap | Of the name rows stacked in one box, a name row above the last one. Or two boxes where the `y + height` of the upper box equals the `y` of the lower box and their horizontal ranges overlap |
| A dashed outline | `dashed: true` on a box or cell. A dashed name row shows again what that name refers to. |
| A bold name, an underlined name | `bold: true` and `underline: true` on a name row. For a box with one cell, they are in the fields of the box. A style applied to only part of a name is in `runs`. |
| A horizontal line dividing sections | A line without `from` and `to` whose `points` are horizontal |
| A memo attached to a box or line | `summary` for the short summary, `detail` for the longer explanation |
| The memo of the whole file | `summary` and `detail` at the top level of the file. They apply to every page. |

The editor snaps the position and size of boxes to a 10-pixel grid, so the gap between boxes placed against each other is exactly 0. Boxes with a gap other than 0 are not considered to be placed against each other.

## 6. Editing a File Open in the Editor

The editor watches the file it has open, and when another program changes the file, it reads it again right away and shows it. An agent can therefore edit a file while the editor has it open.

- If the editor has no unsaved changes, it shows the changed content as it is. It does not align the origin in this case, so the coordinates that the agent wrote stay as they are. The user can undo to go back to the content before the change, and that content is saved automatically again.
- If the editor has unsaved changes, it stops autosave and asks the user whether to load the file content or to overwrite it with the editor's content. The editor never overwrites changes from another program without asking.
- If the changed file cannot be read, the editor shows the last content it read, and reads the file once it has been fixed so that it can be read again.
- If the changed file differs only in indentation or field order and otherwise matches what the editor shows, the editor treats it as saved without reading it again or asking. This happens when another editor window with the same file open saves the same edit.

The editor does not notice at once when the file of a picture changes. It reads changed and new pictures again when it reads the `.ttd` again and when the user comes back to the editor window. To add a new picture, put its file in place first and then edit the `.ttd`.

Once a file has been saved, the editor saves it automatically one second after the last edit each time it is changed. It then writes the whole file again in the format of this document, so the indentation and field order that an agent wrote are not kept.

## 7. Earlier Versions

Files of version 12 and earlier have no block arrows (`"arrow"`) and no `paddingX` or `paddingY`. The editor reads such a file as it is. Earlier editors, which read files up to version 12, do not open version 13 files.

Files of version 11 and earlier have no double lines (`double`). The editor reads such a file as it is. Earlier editors, which read files up to version 11, do not open version 12 files.

Files of version 10 and earlier have no ellipses, diamonds, straight lines (`straight`) or end markers that show how many take part in a relationship. The editor reads such a file as it is. Earlier editors, which read files up to version 10, do not open version 11 files.

Files of version 9 and earlier have no pictures. The editor reads such a file as it is. Earlier editors, which read files up to version 9, do not open version 10 files.

Files of version 8 and earlier have no `fromPosition` or `toPosition`. The editor attaches the fixed ends of such a file to the middle of the part of the side. Earlier editors, which read files up to version 8, do not open version 9 files.

Files of version 7 and earlier have no start, end or choice marks, line labels or line memos. The editor reads such a file as it is, and texts placed separately beside lines stay texts. Earlier editors, which read files up to version 7, do not open version 8 files.

Files of version 6 and earlier have no `summary` or `detail` at the top level, which hold the memo of the whole file. The editor reads the memo of such a file as empty. Earlier editors, which read files up to version 6, do not open version 7 files.

Files of version 5 and earlier have `memo`, which holds a single memo, instead of the `summary` and `detail` of a box. When the editor opens such a file, it reads `memo` as the summary.

Files of version 4 and earlier have no `fromCell` or `toCell`. When the editor opens such a file, it chooses a cell for each line end from the end coordinates in `points`, as described in section 4. In earlier versions, the connection point on a left or right side was at the middle of the first row, so an end fixed to a left or right side stays where it is. The connection point on the top or bottom side was at the horizontal middle of the box, so an end fixed to the top or bottom side attaches to the cell that takes up the horizontal middle of the box, and moves to the middle of that cell if its row has several columns.

Files of version 3 and earlier have no pages, and have `nodes`, `lines` and the paper settings `page` at the top level. The editor reads such a file as a single page, names it `페이지 1` or `Page 1` depending on the editor's language, and reads `page` as the `paper` of that page.

Version 2 files have no cells, and record a titled box as a box whose `type` is `"titled-box"`. When the editor opens a version 2 file, it reads titled boxes as follows.

- If `height` is greater than 30, the box is read as a box with a title row 30 high and a body row below it. `text`, `bold` and `underline` go to the title row, `titleFill` to the background color of the title row, and `fill` to the background color of the body cells. Without `titleFill`, the title row uses `fill` too.
- If the vertical divider of the body area, `dividerX`, lies inside the box, the body row is split into two cells at that position, and the title row becomes a cell merged across both columns. Each contained box goes into the body cell on the side where its center lies.
- If `height` is 30 or less, the box is read as a box with one cell.

Version 1 files have no `startMarker`, `endMarker`, `markerSize`, `fill` or `titleFill`, and each line has `arrowhead`, which tells whether its end point has an arrowhead. When the editor opens a version 1 file, it reads `endMarker` as `"arrow"` when `arrowhead` is `true` and as `"none"` when it is `false`, and reads titled boxes the same way as in version 2. A file of an earlier version is recorded as version 13 when it is saved.

## 8. Example

The file below is a diagram with one page. The body of the Player titled box is split into two columns, with an HP box in the left cell and the text 100 in the right cell. An arrow runs from HP down to the Stats titled box, and a horizontal line divides the space between them.

```json
{
  "about": "Twin Turbo Diagrams diagram, saved as JSON for people and agents to read. Editor and file format: https://github.com/dove-creative/twin-turbo-diagrams",
  "format": "twin-turbo-diagrams",
  "version": 13,
  "summary": "플레이어의 체력과 능력치의 관계를 보여 준다.",
  "pages": [
    {
      "id": "4f1c2a9b7e",
      "name": "페이지 1",
      "nodes": [
        {
          "id": "9917e6514f",
          "type": "box",
          "x": 100,
          "y": 40,
          "width": 200,
          "height": 120,
          "columns": [100, 100],
          "rows": [30, 90],
          "cells": [
            {
              "row": 0,
              "column": 0,
              "columnSpan": 2,
              "text": "Player",
              "bold": true,
              "fill": "#dae8fc"
            },
            {
              "row": 1,
              "column": 0
            },
            {
              "row": 1,
              "column": 1,
              "text": "100"
            }
          ],
          "children": [
            {
              "id": "d26fd4439b",
              "type": "box",
              "cell": [1, 0],
              "text": "HP",
              "x": 110,
              "y": 90,
              "width": 80,
              "height": 40,
              "summary": "플레이어의 체력 값이다.",
              "detail": "0이 되면 사망한다.",
              "link": "https://example.com/hp"
            }
          ]
        },
        {
          "id": "44cb936747",
          "type": "box",
          "x": 160,
          "y": 300,
          "width": 200,
          "height": 120,
          "rows": [30, 90],
          "cells": [
            {
              "row": 0,
              "column": 0,
              "text": "Stats"
            },
            {
              "row": 1,
              "column": 0
            }
          ]
        }
      ],
      "lines": [
        {
          "id": "ac87af8441",
          "from": "d26fd4439b",
          "fromCell": [0, 0],
          "to": "44cb936747",
          "toCell": [0, 0],
          "startMarker": "none",
          "endMarker": "arrow",
          "points": [
            [175, 130],
            [175, 300]
          ]
        },
        {
          "id": "94b44764c2",
          "startMarker": "none",
          "endMarker": "none",
          "points": [
            [40, 220],
            [600, 220]
          ]
        }
      ]
    }
  ]
}
```
