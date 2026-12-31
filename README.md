# Twin Turbo Diagrams

[한국어](README.ko.md)

Twin Turbo Diagrams is a desktop editor for drawing UML class and state diagrams, ERDs, Rack and Twin Turbo Composition (TTC), and saving them as JSON files that people and agents can read together.

The editor records the containment and position of boxes, and what each line connects and how its ends are drawn. In the picture below, `Loan` is joined by lines to `Member` and `BookCopy`, the `1` and `0..*` beside the line ends give their multiplicities, and the hollow triangle shows that `BookCopy` inherits `LibraryItem`. Reading the cells of each class and the ends of the lines, an agent can tell the attributes and operations of each class and how the classes are related.

Everything about the content and relationships of a `.ttd` is written in the file. Containment is read from nesting, connections from box ids, and Rack sections and TTC stacking from coordinates. So after reading or changing a file, an agent does not render it to an image or open the editor to check its content and relationships; it only checks that the file follows the [File Format](docs/File%20Format.md). It renders only when asked to check how the diagram looks, such as cut-off or overlapping text.

<img src="docs/images/class.png" alt="Class diagram editing screen in which Loan connects Member and BookCopy, and BookCopy inherits LibraryItem" width="900">

## Features

- **Layout and containment** — Drag boxes, titled boxes, lines, start, end and choice marks, ellipses, diamonds, block arrows and texts from the Shapes panel on the left. The Shapes panel starts folded and opens with its button in the top bar or `[`. Opening or closing the Shapes panel leaves the diagram in the same place on screen, and the panel covers the left of the canvas. A box inside another belongs to the cell it lies in, and moving it grows that cell and the parent box so that they keep a margin of one grid step. When several boxes are dragged into another box together, boxes that land in the same cell keep their arrangement, and a cell that is too small grows to hold them all. Boxes outside go in only when the box held with the mouse goes in from outside, and they stay outside when the held box is already inside. With several boxes selected, each shows its handles, and dragging one of them moves the same side of every selected box by the same amount. The positions and gaps of the boxes are not adjusted, so boxes stacked above each other overlap when their heights grow past the gap between them. Texts selected with them keep their size, and a box that looks small on screen shows only some of its handles, or none, so that there is room left to drag it.
- **Text size** — The size of a text follows its text, and its lines break only where you press `Enter`. When a change makes the text wider or narrower, its left edge, middle or right edge stays in place, whichever it is aligned to. Select a single text and drag a handle to set its size yourself, and from then on its lines wrap to that width. Changing the text or its style keeps the width, and the height follows the number of lines. A height set taller than the text grows only when the text overflows it. It cannot be made shorter than the text. 'Fit to Text' in the Properties panel makes the size follow the text again. Like a box, a text that looks small on screen shows only some of its handles, or none.
- **Cells** — Right-click a cell to add a cell above, below, left or right of it, or add a column or row at the end from Cells in the Properties panel. In a box with several cells, a whole row goes above or below, and a whole column left or right. The outline of the box stays and its cells are divided: the new cell gets an equal share and the others shrink in proportion. When the cell sizes do not divide into whole numbers, the box grows by a few pixels, and title and name rows keep their height. Drag a border to resize cells. Dragging further once a neighboring cell reaches its smallest size or a box inside it pushes the whole rows or columns beyond the border along with the boxes inside, and the box grows that way. In the selected box, click a cell, or `Shift`-click to select several, then merge, split or delete them in the Properties panel. Select a whole row or column and press `Delete` to delete that row or column; with only some cells selected, `Delete` clears their text. Drag a selected cell up or down and its row follows the mouse and swaps places with its neighbors, or drag it left or right to move its column the same way, or press `Alt`+arrow keys to move them one place at a time. One selected cell moves its whole row or column, and cells selected across several rows or columns move them together. Moved rows and columns keep their size, and the boxes inside and the line ends follow their cells. A cell merged across several columns, such as a title, stays in place when a column moves. Rows and columns cannot go where they would split a merged cell. To move the box while cells are selected, drag a cell that is not selected, or press `Esc` to deselect the cells first. Deleting a row or column also deletes the boxes in its cells, with what is inside them and the lines attached to them. A titled box is a box with a content cell under a title row, and its cells are added in the same way as for any box. Stacking one more name row on top of the title row shows a single object continued under its base, like TTC stacking.
- **Padding** — Select cells or boxes and set 'Top and bottom' and 'Left and right' under 'Padding' in the Properties panel, from 0 to 20 grid steps of 10 pixels each. The cell then fits the boxes inside with exactly that space, and keeps it until the value is cleared. When a box inside moves or changes size, it stays where it was put and the edges of the cell follow, and the cell grows or shrinks when boxes enter or leave. One direction can be set alone. When another cell in the same row or column holds more, the row or column fits that cell. In a direction with a padding, dragging a handle of the box returns to the padding. A new box starts with 2 steps in both directions, which a titled box has in its content cell. 'Preferences' changes this default, which does not affect boxes that are already there. Clearing the value leaves the cell at its size, which then keeps at least 10 pixels around its boxes.
- **Merging boxes** — Select two boxes in the same cell that touch above and below with the same width, or side by side with the same height, and press 'Merge Boxes' in the Properties panel to make them one box divided into cells. The rows of the lower box go under the rows of the upper box, and the columns of the right box go to the right of the columns of the left box, and the borders of both boxes along the side they share all stay. The boxes inside, line ends and links move to the merged box, and lines between the two boxes are deleted. When only one box has a memo, that memo stays; when both do, the memo of the box selected first stays. When the two boxes were selected together, as by a selection rectangle or `Ctrl+A`, and both have memos, a dialog asks which memo to keep. The merged box takes the id of the box whose memo stays.
- **Detaching cells** — Select a whole row or column of a box and press 'Detach Cells' in the Properties panel to make the selected cells a new box in the same place. It is the reverse of merging boxes: the detached box touches the original box, and 'Merge Boxes' joins them again. Detaching a row or column in the middle makes the rows or columns after it a box of their own too. The id, memo and link of the original box go to the first of the parts that remain, and the new box is created selected and without a memo. Boxes inside and line ends follow their original cells. Borders that the detached box does not use are removed.
- **Connections and snapping** — Drag a connection point on the edge of a box to draw an arrow. Line ends attach to the cells of a box. When the mouse is over a box, every cell on its outside shows a × connection point, as in draw.io, in the middle of the stretch of the side that it takes up, so in a box with stacked name rows an arrow can start from a lower name row too. A line end attached to a connection point stays on that point when the box moves. An end dropped elsewhere on a side stays at the nearest grid step, so several lines can attach side by side along one side. An end dropped inside a box attaches to the outer cell where it was dropped and changes side as it moves. An end dropped on an inner cell attaches to the nearest outer cell. Line ends follow their cells when rows or columns are added, deleted or moved and when cells are merged or split. A selected line shows a handle in the middle of each segment; drag a handle to move the segment by grid steps. A moved segment stays in place when boxes move, and 'Use Automatic Route' in the Properties panel takes the line back to its automatic route. With several horizontal lines or several vertical lines selected, dragging an end of one of them moves the ends on the same side of all of them by the same amount, so their lengths change together. The ends then move only along the lines, and ends attached to boxes and lines that bend or slant stay as they are. The positions and sizes of boxes snap to a 10-pixel grid, and connecting lines bend at right angles. A line with 'Straight line' turned on in the Properties panel joins its two ends directly at any angle without bending, and its segments cannot be moved. An end of such a line dropped inside a box points at the middle of the box, and one dropped on a connection point stays there.
- **Line labels** — Double-click a line, or select it and press `Enter`, to write a label at its middle. 'Line labels' in the Properties panel also writes labels at its start and end. Write the condition of a transition in a state diagram at the middle, and UML multiplicities at the ends. Labels stand beside the line in its color, and follow the line when boxes or segments move. A dragged label remembers how far it is from the place chosen automatically, and goes back there when it is dropped near that place or when 'Reset label positions' in the Properties panel is pressed. A label whose text is all deleted goes away.
- **State diagrams** — Put a start mark (a filled circle) where a flow starts, an end mark (a circle in a ring) where it ends and a choice mark (a diamond) where it branches on a condition. The three marks move, take lines, go into other boxes and hold memos and links as boxes do. They have no text or cells and keep their size, so write the conditions of a choice as labels of the lines attached to it. Lines attach to the middles of the four sides of a mark, which are the corners of the diamond. To draw a transition that comes back to its own state, start dragging from a connection point of a box and drop the line on another connection point of the same box. Dropping it inside the box makes no loop. Transitions that go both ways between two states overlap unless they are attached to different connection points. A state drawn as a titled box has connection points on each cell, so one line can go from the title row and the other come back to the content cell.
- **ERDs** — Draw entities as boxes, attributes as ellipses and relationships as diamonds to make an ERD in Chen's notation. Ellipses and diamonds move and resize as boxes do, and have text, a background color, a dashed border, a memo and a link. They cannot be divided into cells or hold pictures or other boxes, and a fixed line end attaches to the middle of one of their four sides. Text wraps to the width of the rectangle around the shape, so enlarge the shape when the text crosses its outline. Join attributes to their entity with lines that have 'Straight line' turned on. The bar (one), circle (zero) and crow's foot (many) among the end markers show how many take part in a relationship. For example, a circle with a crow's foot means zero or many, and two bars mean exactly one. When drawing many lines, select a line made straight and press 'Set as Default Style', and new lines are straight too.
- **Block arrows** — A block arrow is a thick arrow that holds text. Drag the orange dot of a selected arrow to change the length of its head and the thickness of its shaft, and the dot outside it to turn it to any angle. `Shift` turns it in steps of 15 degrees, and close to horizontal or vertical it stays at that angle. 'Arrow shape' in the Properties panel has four directions and the numbers for the rotation, head length and shaft thickness, and 'Default Shape' brings the first shape back. The text stays horizontal when the arrow turns. It moves and resizes as a box does, and has text, a background color, a dashed border, a memo and a link. Lines attach to its tip, its tail and the middles of its two sides, and it holds no other boxes. A slanted arrow does not resize together with other boxes.
- **Line and box formatting** — Set the markers and marker size at both ends of a line, and the color of the line, and draw the line dashed or double. The two can be used together. 'Swap Start and End Markers' swaps the markers of the two ends and keeps the direction of the line. The markers that show how many take part in a relationship are folded; click 'Relationship markers (ERD)' to show them. Choose the color from the same swatches as the text color or pick any color with 'Other color'; end markers are drawn in the color of the line. When several lines overlap or cross on one route, it is hard to tell which box a line comes from. Coloring the lines that branch from one box in one color and the lines of other boxes in other colors lets you follow each line through the stretch where they overlap. Choose a marker size from the list, or click the number, type a whole percentage from 10 to 500 and press `Enter`. A value out of range becomes the nearer limit. 'Copy Style' (`Ctrl+Shift+C`) in the Properties panel remembers the end markers, marker size, dash, double line, color and straightness of the selected line, and 'Paste Style' (`Ctrl+Shift+V`) gives that style to the selected lines. The copied style stays until the window closes, so it can be pasted onto other pages and documents in the same window. When boxes and lines are selected together, for example everything with `Ctrl+A`, arrow settings appear at the bottom of the Properties panel. These settings and Paste Style apply only to arrows with end markers, and leave lines without end markers, such as lines that divide sections, as they are. Select a line and press 'Set as Default Style' in the Properties panel, and new arrows take the end markers, marker size, dash, double line, color and straightness of that line. Select a line without end markers instead, and lines drawn with the line tool, rather than arrows, take its marker size, dash, double line, color and straightness. The default style is saved in the app, not in the document, so it stays after a restart. Under Text style in the Properties panel, make the text of cells bold, italic, underlined or colored, align it horizontally (left, center, right) and vertically (top, middle, bottom), and set its font size and line spacing. Choose the font size from the list or change it a step at a time with the − and + buttons beside it. While editing text, select part of it by dragging to apply a style or color to that part only. Text that overflows its cell is shown as fully as possible by narrowing the space between lines. Texts start left-aligned. Under Cell style and Background, set a dashed border and a background color for each cell. A border between a dashed cell and a solid one is drawn solid.
- **Pictures** — Drop a picture file on an empty part of the canvas, or paste a copied picture with `Ctrl+V` while nothing is selected, to place it on its own. It moves, takes lines and holds a memo and a link as a box does, and dragging a corner handle resizes it in proportion. Drop a picture file on a box, or select a cell or a box of one cell and press `Ctrl+V`, to put the picture in that cell. The cell keeps its size, and its text and the boxes inside show over the picture. In the Properties panel, choose 'Fit' to show the whole picture or 'Fill' to fill the whole cell, and press 'Remove Picture' to take it out. Several pictures added together are placed side by side instead of in a cell. PNG, JPEG, GIF, WebP, AVIF, BMP and SVG files can be added. Pictures are kept in the `file name.images` folder next to the `.ttd` rather than inside it, and the `.ttd` holds only their relative paths, so an agent can open just the pictures it needs. **Move this folder along with the `.ttd` file.** Where a picture file cannot be found, its path shows instead. Adding a picture to a document that was never saved opens the save dialog first, and saving under another name in another folder copies the pictures along. Deleting a picture from the diagram leaves its file in the folder.
- **Pages** — Keep several pages in one document and move between them with the tabs at the bottom left. Double-click a tab or press `F2` on it to rename it, and duplicate, delete or reorder pages from its right-click menu. Adding and deleting pages can be undone too.
- **Finding boxes** — `Ctrl+F` opens a search box at the top right of the canvas. It finds boxes and texts on every page whose cells hold the typed text or whose id starts with it, ignoring case and line breaks. Memos and line labels are not searched. While you type, it goes straight to the first result from the current page, centers the found box on screen and selects it. `Enter`, `Shift+Enter` and the arrow buttons of the box go to the next and previous results. Results follow the order of the pages, and within a page go from top to bottom and left to right; after the last result the search starts over from the first. Closing the box with `Esc` leaves the found box selected, and pressing `Ctrl+F` again opens the box with the last query selected.
- **Memos and links** — Write Markdown memos on boxes and lines in the Properties panel on the right, and link a box to a web address, a file or another box in the same diagram. A memo has a summary that says briefly what the box or line is and a detail that explains it at length; in the Properties panel the summary is above the detail. Hovering over a box or line shows its summary in a tooltip, or its detail when there is no summary. A box with a memo carries a memo icon at its top right, while a line carries none. Lines hold no links. With nothing selected, the Properties panel shows the summary and detail of the whole file. A file has one memo, which all of its pages share, and the saved file records it ahead of the pages so that agents read it before the boxes. The link section starts folded, and shows the link beside its folded title when there is one. Like Obsidian's live preview, a memo shows its Markdown formatting as you write. Marks such as `##` and `**` show only where the cursor is, and all of them hide when you leave the memo. Headings, bold, italic, strikethrough, inline code, bullets, checklists, quotes and links are formatted, and tables and code blocks are shown as written in a monospaced font. Clicking a checkbox switches `[ ]` and `[x]` in the text. A formatted link opens with a click, and a link whose marks show opens with `Ctrl`-click. Like the link of a box, a link opens a web address, a file or `#boxid`. HTML shows as plain text, and an image shows as a link to its address. `Esc` in a memo ends editing. The summary grows with its text, and dragging the bottom edge of the detail sets its height, while a double-click lets it grow with its text again. Drag the left edge of the Properties panel to widen it, and double-click it to go back to the default width. Write the following in the summary and the detail.
    - **Summary:** Say what the box or line is in one sentence only. The name of the box already shows in its cell, so do not repeat it. In the summary of the file, say what the file shows.
    - **Detail:** Write only the details that apply, such as usage, types, parameters and return values, or lifecycle.
- **Bottom panel and file explorer** — The bottom panel button at the right of the top bar or `'` opens a panel at the bottom of the canvas. The file explorer on its left shows the folder of the open file, and its right side shows the memo of the selected box or line, or of the file when nothing is selected, at full width for editing. The summary takes the left third and the detail the rest, without the name of the cell. While the bottom panel is open, the Properties panel does not show the memo. In the file explorer, click a folder to expand or collapse it, and double-click a `.ttd` or `.drawio` file to open it in the editor; other files open in the program that Windows associates with them. Executable files are not opened, and items whose names start with `.` are hidden. The open file shows in blue; the arrow button at the top shows the parent folder, and the target button shows the folder of the open file again. Click a file that is not a diagram, or select it with the arrow keys, to show its content read-only in place of the memo. Markdown is formatted like a memo, with tables drawn as tables, and other text is shown as written in a monospaced font. The file is read again as soon as another program changes it, and the content of files that are not text or are larger than 2 MB is not shown. Selecting another shape on the canvas or pressing 'Show Memo' goes back to the memo, and 'Show File' in its place goes back to the last chosen file. The list is read again when you come back to the window or press the refresh button. Drag the line between the file explorer and the memo to set the width of the explorer, and the top edge of the panel to set its height; double-clicking either goes back to the default size. The bottom panel leaves a third of the canvas height, and zooming, fitting to the screen and new shapes use the visible area above the panel. `[`, `]` and `'` show or hide the Shapes panel, the Properties panel and the bottom panel. Which panels are open, their sizes and the height of the detail are saved in the app, so the next start opens with the last layout.
- **Saving files** — A `.ttd` file records containment as nested boxes and positions as absolute coordinates. A connecting line keeps the box ids and cells at both its ends and the route drawn on screen. Opening a file tidies its coordinates by moving the drawing of each page to start 40 pixels right of and below the origin. This move is saved like any edit; undoing it right away goes back to the coordinates of the opened file, and a notice with an 'Align Again' button appears at the bottom of the screen. Pages with paper settings imported from draw.io are not moved.
- **draw.io compatibility** — Choose a `.drawio` file in Open, or drop it onto the window, to bring all its pages in as a new document, or export a document as a copy that can be edited in draw.io.
- **Import** — Add the chosen pages of another `.ttd` or `.drawio` file to the current document as new pages, or paste one page onto the current page.
- **Image export** — Press Export and choose PNG, PDF or SVG as the file type in the save dialog to save the current page or all pages. Text wraps at the same places as on screen.
- **Copy Path and Open Folder** — Press 'Copy Path' in the top bar, or `Ctrl+C` with nothing selected, to copy the full path of the open file to the clipboard. Use it to point an agent to the file. 'Open Folder' opens the folder of the file in File Explorer with the file selected. When the file has been deleted, it opens only the folder. Both buttons are disabled for a document that has not been saved yet, and `Ctrl+C` does not copy a path either.
- **Menus in a narrow window** — When the window is so narrow that the menus of the top bar would overlap the tool buttons, the menus from File to Help fold into a single menu button with three horizontal lines. The button lists the same entries vertically, and File, Language and Help open as submenus to the right.
- **Preferences** — 'Preferences' in the top bar sets the padding of new boxes, at the top and bottom and at the left and right. With an empty field, new boxes have no set padding. A change is saved in the app at once and applies to every open window.
- **Language** — The editor can be used in Korean and English. At first it follows the display language of Windows, and shows English when that is not Korean. Choose 'Use System Language', '한국어' or 'English' under Language in the top bar, and the menus, panels, help, dialogs and the Recent Files of the taskbar Jump List switch to that language at once in every open window. The chosen language is saved in the app. Text written in diagrams does not change; new page names, the default text of new texts and titled boxes, draw.io import reports and the selection text for agents follow the language of the moment. The installer is available in Korean only.
- **Telling an agent about the selection** — Select one or more boxes or lines and press `Ctrl+C`, and text that describes the selection goes to the clipboard along with the copy for pasting in the editor. The first and last lines of the text are separators of 30 `-` characters, so it stands apart from the rest of a chat message. Pasted into an agent's chat, it gives the file path, the page name and id, the name, id and parent box name of each box, and the id, end box names and labels of each line. Box and line ids are unique only within a page, so the agent looks objects up by id within that page. With cells selected, it also lists the `[row, column]` and text of the selected cells. For a document that has not been saved, it says to save the document first in place of the file. `Ctrl+V` in the editor pastes the shapes as usual, and `Ctrl+X` does not change the text on the clipboard, because the text would point to deleted objects.

  ```text
  ------------------------------
  Twin Turbo Diagrams selection
  File: C:\work\class.ttd
  Page: Class Diagram (id: class)

  2 boxes
  - Member (id: member)
  - Loan (id: loan)

  1 line
  - id member-history: Member → Loan (Start label: 1, End label: 0..*)
  ------------------------------
  ```
- **Several windows** — When another file is opened from File Explorer or the Jump List while the editor is running, the running app opens a new window for it right away. Each window edits and saves its own document, and the app quits when the last window closes.
- **Auto save and file watching** — Once a file has been saved, every change saves it again automatically after one second. When another program such as an agent changes the file, the editor reads it again right away, and when the editor has unsaved changes it asks which to keep. When the same file is open in two windows, changes saved in one show in the other. When the changed file matches what is on screen, the editor treats it as saved without asking.

## Requirements and Installation

On Windows x64, run `TwinTurboDiagrams-Setup.exe` to install the editor for the current user account. Open the editor by choosing 'Twin Turbo Diagrams' in the Start menu or by double-clicking a `.ttd` file in File Explorer. If Windows asks which program to use, choose Twin Turbo Diagrams.

If an icon pinned to the taskbar before points to an old executable, unpin it and pin 'Twin Turbo Diagrams' from the Start menu again. To uninstall the app, find Twin Turbo Diagrams under 'Apps' → 'Installed apps' in Windows Settings.

### Running from Source

Node.js 22.12 or later and npm are required. Run the following commands at the root of the repository.

```powershell
git submodule update --init --recursive
npm ci
npm run dev
```

The first command prepares the conventions submodule that holds the Rack and TTC rules. `npm run dev` opens the editor in development mode. To run the built app, run `npm run build` and then `npm start`. Both keep their settings apart from the installed app.

### Building the Windows Installer

```powershell
npm run package
```

The installer to distribute is created as `TwinTurboDiagrams-Setup.exe` at the root of the repository. Intermediate build output stays in `dist/`. Every file in the installer is checked, and if any is damaged the build fails without copying the installer to the root of the repository. In that case, run the command again. An installer built without code signing may show a Windows SmartScreen warning when it first runs.

### Building and Installing the Obsidian Plugin

The plugin shows and edits `.ttd` files in tabs of Obsidian. It works in the desktop app of Obsidian 1.8.7 or later, and not in the mobile app.

```powershell
npm run build:obsidian
```

1. Copy the `dist/obsidian/twin-turbo-diagrams` folder into the `.obsidian/plugins` folder of the vault. Create the `plugins` folder if there is none.
2. Under 'Community plugins' in the settings of Obsidian, turn on community plugins, then turn on Twin Turbo Diagrams in the list of installed plugins. If it is not in the list, reload the list or restart Obsidian.

To replace the plugin with a newer build, overwrite the folder, then turn the plugin off and on again. See [Viewing and Editing in Obsidian](#viewing-and-editing-in-obsidian) for how to use it.

## Quick Start

1. In the editor, press `Ctrl+O` and open the [library loan class diagram](samples/class.ttd). Dropping the file from File Explorer onto the editor window opens it too.
2. Select the green `Loan` and read its memo in the Properties panel.
3. Press `Ctrl+F` and type `isbn`. The attributes of `BookCopy` are selected and move to the center of the screen.
4. Save a copy with `Ctrl+Shift+S`, then select `Member` and edit its memo. An open file is saved automatically with every change, so save a copy first to keep the sample file as it is.

Open the [state diagram sample](samples/state.ttd) to see the states that a book copy goes through as it is loaned and reserved, the [ERD sample](samples/erd.ttd) to see the entities, attributes and relationships that a loan needs, or the [TTC sample](samples/ttc.ttd) to see the same loan divided into Rack sections, with the steps that a loan goes through and the direction of dependencies.

### Pages

A document has one or more pages. Each page has its own canvas, and the tabs at the bottom left of the screen show the page names.

| Action | How |
| --- | --- |
| Switch pages | Click a tab, `Ctrl+PageUp` / `Ctrl+PageDown` |
| Add a page | `+` to the right of the tabs. An empty page is created right after the current page. |
| Rename | Double-click a tab or press `F2` on it, type the name and press `Enter`. `Esc` cancels. |
| Duplicate, delete, reorder | The right-click menu of a tab. The only page cannot be deleted. |

Adding, duplicating, deleting, renaming and reordering pages can be undone, and undoing shows the page where the change happened. Only switching pages does not create an undo step. The zoom and scroll position of each page are kept per page while the app runs. An internal link looks for the box on the same page first, and otherwise goes to the other page that has the box.

### Importing draw.io Files

1. Press 'Open...' in the File menu or `Ctrl+O` and choose a compressed or uncompressed `.drawio` file. The open dialog shows `.ttd` and `.drawio` files together. Dropping the file onto the editor window works too.
2. Choose the conversion: 'Import shapes as they are' or 'Restore TTC containment'. Restoring TTC containment is the default. Importing shapes as they are brings in each shape as a box and reads only the containment that the file states.
3. Check the number of pages, boxes and lines and the items to be converted or left out, then press 'Open'. After the changes of the current document are dealt with, all pages of the draw.io file open in a new document with the same order and names. Line end markers come in at the size that matches the length drawn in draw.io: a draw.io size of 12 becomes 65%, and a line without a size becomes 35%. For the end markers that show how many take part in a relationship, a size of 12 becomes 100%, and a line without a size becomes 57%.
4. Save the `.ttd` file with `Ctrl+S`. The original `.drawio` is neither saved automatically nor watched.

### Importing Other Files

Press 'Import' in the top bar to open a file dialog that shows `.ttd` and `.drawio` files together, as Open does. One or more pages of the chosen file come into the current document; the chosen file is not opened, and the save path of the current document stays the same. The memo of the whole chosen file does not come in.

1. After choosing a file, check the pages to bring in from the list of pages. All pages start checked, and 'Select All' and 'Deselect All' change them at once. A `.drawio` file uses the same conversion settings as Open.
2. When the current page is empty, the first page takes its place along with its name, and the rest come after it as new pages. Otherwise, choose 'Add as new pages' or 'Paste into the current page'. Pasting is available when only one page is chosen.
3. Press 'Import'. New pages are created right after the current page with the order and names of the source, and the first of them is shown. Pasted shapes are placed on the grid in the middle of the screen and selected, and internal links that pointed to boxes in the source point to the pasted boxes.

When an imported `.ttd` page has pictures, they are copied into the `.images` folder of the current document. If the current document was never saved, the save dialog opens first.

An import can be undone in one step.

Restoring TTC containment first merges two boxes that share a whole side, that is, boxes of the same width and horizontal position joined above and below, or boxes of the same height and vertical position joined side by side, into one box. Each box becomes a cell of the merged box, and the shapes inside and the lines attached to it move to the merged box. A separately drawn title and body become a title row and a content cell, and a card attached right under a base card becomes one box with stacked name rows. Several memos are merged into one memo divided by box name. Two boxes joined by a line are not merged.

Then, for each card with a name row 30 pixels high or less at its top, the shapes lying wholly within its body cell become children of that cell. Shapes that already have containment in draw.io and shapes on another layer are left out. A card drawn inside a body first takes in the shapes of its own body, then becomes a child of the outer card. The positions and sizes of shapes do not change.

A UML class gets a cell for each compartment divided by lines under its title row, with the field lines of the compartment as the text of that cell. A table brings its rows and columns in as cells as they are, merged cells included. Other draw.io containers with a title area come in as titled boxes. When a title area is lower than 30 pixels, the box grows and the shapes inside move down by as much. The start and end symbols of draw.io state diagrams and diamonds without text come in as start, end and choice marks, and start and end symbols with text become rectangles. Ellipses and diamonds with text come in as ellipses and diamonds, but become rectangles when other shapes are inside them, and their double lines become single. Icons and pictures become rectangles. A double line of draw.io comes in as a double line, and a block arrow with one head as a block arrow with its angle and shape. A line drawn straight at an angle in draw.io comes in as a straight line. When one horizontal or vertical segment can join the two boxes, though, the line is drawn that way. A line whose waypoints run only horizontally and vertically keeps its route, and the editor works out the route of other lines again. Text attached to a line becomes the start, middle or end label of the line by its position, and several texts in the same place are joined with line breaks. draw.io draws the text of a line over the line, so text that overlaps its line moves beside it, and text away from its line stays where it is. The style of line labels goes back to the default. Hidden layers and shapes and links attached to lines are left out. Line ends attach to the cell that holds their connection point. When touching boxes were merged into cells, they attach to the cell that was their original box. A line end attached to a connection point on a side stays at the same place on that side, and moves to 10 pixels from the corner of its cell when it is closer than that. On start, end and choice marks, ellipses and diamonds, it moves to the middle of the side. Bold, italic, underline, color and horizontal and vertical alignment of text are kept, including where they apply to only part of the text. Font sizes come in per shape. A shape without a font size comes in at 12 pixels, the default of draw.io, and text inside a heading tag or a tag that sets a size comes in at that size. When part of the text has a different size, the size of most of the text in the shape is used. A text whose words would be cut off because the editor's font is wider than draw.io's grows wider. Shape effects go back to their defaults. draw.io has no line spacing setting, so an exported copy records the line spacing separately, and importing it again restores it.

### Exporting Images

Press 'Export' in the top bar to open a save dialog. Choose 'PNG image', 'PDF document', 'SVG image' or 'draw.io file' from the list of file types to save in that format. The save dialog opens with the last exported format chosen. When an image is chosen and the document has several pages, choose 'Current page' or 'All pages' after the save dialog. With all pages, a PDF holds one page for each page in one document, while PNG and SVG make a file for each page named with ` - page name` after the chosen file name. Files with the same names are overwritten without asking. Pages without boxes and lines are skipped. The drawing is placed on a white background with a margin of 20 pixels on every side of the area that holds the boxes and lines. Text wraps at the same places as on the editing screen, and text cut off on screen because it overflows its cell is cut off in the image too. Pictures are stored inside the image file. Memo and link marks and selection marks are not drawn. The save path and auto save state of the open document stay as they are.

| Format | How it is saved |
| --- | --- |
| PNG | Saved at twice the pixels of 100% size. When the longer side would pass 16,384 pixels, it is scaled down to fit. |
| PDF | Each page is saved at the size of its drawing, and its text can be selected and searched. When the longer side passes 200 inches, it is scaled down. |
| SVG | Boxes and lines are saved as shapes, and text as text. Text widths may differ on systems without Segoe UI and Malgun Gothic. |

### Exporting draw.io Files

Choose 'draw.io file' as the file type in the export save dialog to save an editable `.drawio` copy that holds all pages of the document as pages with the same order and names. The save path and auto save state of the open document stay as they are. Line ends fixed to a side stay at the same places in draw.io. A box with only a content cell under its title row is exported as a draw.io swimlane, and any other box with cells as a container that holds a rectangle for each cell. Imported again, both come back as cells. Start, end and choice marks are exported as the start and end symbols and the diamond of draw.io, ellipses, diamonds and the end markers that show how many take part in a relationship as the same shapes of draw.io, and line labels as the text of lines in the same places. A block arrow is exported as the block arrow of draw.io with one head, where the text of a slanted arrow turns with it. A double line without end markers is exported as the double line of draw.io. That line cannot show end markers, so a double line with end markers looks single in draw.io, and becomes double again when it is imported. Pictures are stored inside the copy. draw.io cannot cut the edges of a picture in a cell, so a picture that fills its cell is fitted to show whole as well. When the copy is imported again, pictures become rectangles and the pictures in cells are left out.

**The copy includes pictures, the memos of boxes and lines, internal links, web addresses and file paths.** Check this information before sharing it. The memo of the whole file is not included. File paths and internal links are restored when the copy is imported again. Relative paths open from the location of the newly saved `.ttd`.

A `.ttd` has no default paper size. Only when exporting, the paper size of each page is set by adding a margin of 60 pixels on every side to its boxes and line routes. An empty page is exported at A4 portrait size. Paper settings imported from draw.io are kept, and shapes outside the paper are exported as they are.

### Reopening Recent Files

'Recent Files' in the File menu shows up to 10 diagrams that were opened or saved, newest first. Files with the same name are told apart by the folder path shown under them. Press × at the right of an item to remove only that item, or 'Clear List' to remove the whole history. The files themselves stay.

In the installed app, right-click the Twin Turbo Diagrams icon on the taskbar to open a recent file in a new window. When Windows is set to hide recent items, the File menu of the editor still works.

The paths of recent files are saved per Windows user in `%APPDATA%\Twin Turbo Diagrams\recent-files.json`. Uninstalling the app leaves this list and the diagrams that the user saved.

### Viewing and Editing in Obsidian

With the [plugin installed](#building-and-installing-the-obsidian-plugin), click a `.ttd` file in the file list of Obsidian to open it in a tab. Editing and auto save work as in the desktop app, and when the desktop app or an agent changes the same file, the tab shows the change at once.

| Action | How |
| --- | --- |
| New diagram | 'Create new diagram' in the command palette, or 'New diagram' in the right-click menu of a folder |
| Obsidian shortcuts | Shortcuts that the editor does not use, such as `Ctrl+P`, `Ctrl+O`, `Ctrl+N` and `Ctrl+W`, go to Obsidian. |
| Open a link | Notes, diagrams, pictures and PDFs in the vault open in a new tab of Obsidian, and other files in the program of the system. |

Obsidian opens, creates and renames files, so the File menu of the editor and the file explorer in the bottom panel do not appear. Files export to PNG, SVG and draw.io, and the desktop app exports PDF. The plugin does not show diagrams inside notes.

Moving a tab to another window or split opens the editor again. The edits are saved, but the undo history and the view start over. When a tab closes at nearly the same time as another program changes the file and the two changes collide, the content of the tab is saved in the same folder as 'file name (conflict copy)'.

### Reading the Samples in the Console

After installing the dependencies, run `npm run sample` at the root of the repository to open a `sample>` prompt. To read a sample only once, run one of the following commands.

```powershell
npm run sample -- class
npm run sample -- state
npm run sample -- erd
npm run sample -- ttc
```

`class`, `state` and `erd` read and print the containment and connections of boxes, and `ttc` reads the Rack sections and TTC relationships from positions and prints them. [Using the samples](samples/README.md) shows the four screens, the list of commands and the TTC notations that the sample shows.

### Common Actions

| Action | How |
| --- | --- |
| Add shapes | `1` or `B` box, `2` titled box, `3` line, `4` start mark, `5` end mark, `6` choice mark, `7` ellipse, `8` diamond, `9` block arrow |
| Tools | `V` select, `H` pan, `A` arrow, `L` line |
| Pan and zoom | Wheel to zoom, drag with `Space` or the wheel button held to pan, `Shift`+wheel to pan sideways, `Z` or `Ctrl+Shift+H` to fit everything |
| Find boxes | `Ctrl+F`, `Enter` next result, `Shift+Enter` previous result, `Esc` close |
| Show or hide the grid | `Ctrl+Shift+G`. Shapes still snap to the grid when it is hidden. |
| Show or hide panels | `[` Shapes panel, `]` Properties panel, `'` bottom panel |
| Edit text | Double-click a box, cell or line, `Enter`, `F2` |
| Move a line label | Drag the label. 'Reset label positions' in the Properties panel puts it back. |
| Line at any place on a side | Drag a line end and drop it on the side. It attaches at the nearest grid step. |
| Line back to its own box | Drag from a connection point and drop on another connection point of the same box, or elsewhere on its sides |
| Straight line at an angle | Select the line and turn on 'Straight line' in the Properties panel |
| Text style | `Ctrl+B` bold, `Ctrl+I` italic, `Ctrl+U` underline. While editing text, applies only to the selected text |
| Font size | `Ctrl+Shift+>` one step larger, `Ctrl+Shift+<` one step smaller |
| Copy and paste line style | `Ctrl+Shift+C` / `Ctrl+Shift+V`. Selected with boxes, it pastes onto arrows only. |
| Select several by dragging | Dragging from an empty spot selects the boxes and lines that lie whole inside the area. With `Ctrl` held, it also selects those that the area only touches. `Shift` adds to the selection. |
| Add a text | `T` to type right away at the mouse, or double-click an empty spot |
| Add a cell | Right-click a cell and choose above, below, left or right. The new cell is selected, so `Enter` lets you type in it right away. |
| Add a column or row | Add Column or Add Row under Cells in the Properties panel. A new column takes the background color of the cell beside it, and a new row has a transparent background. |
| Select cells | Click a cell in the selected box, `Shift`-click other cells |
| Move out of the parent or into another cell | Drag with `Ctrl` held |
| Move a copy | Drag with `Alt` held |
| Move only horizontally or vertically | Drag with `Shift` held. Moves only along the axis you moved more. |
| Resize | Drag a handle; with `Alt` the opposite side moves too, with `Shift` the cell proportions stay. Several selected boxes resize together. A text resizes only when it is selected alone, and 'Fit to Text' in the Properties panel undoes it. |
| Horizontal or vertical line | `Shift` while drawing a line |
| Open a link | Click a box with `Ctrl` held |
| Open a file | `Ctrl+O`, or drop a `.ttd` or `.drawio` file onto the window. When several files are dropped, the first of them opens. |
| Switch pages | Click a tab, `Ctrl+PageUp` / `Ctrl+PageDown` |
| Edit | `Ctrl+Z` / `Ctrl+Y`, `Ctrl+C` / `Ctrl+V`, `Ctrl+D`, `Delete`, arrow keys |
| Paste | `Ctrl+V`. The mouse cursor becomes the top left of the pasted shapes. With the cursor inside a box, they go into that cell, which grows to fit them. Pressing it again without moving the cursor pastes a little further off each time. With the cursor outside the canvas, they are pasted in the middle of the screen. |
| Add a picture | Drop a picture file on the canvas or a box, or copy a picture and press `Ctrl+V`. Dropped on a box or pasted with a cell selected, it goes into that cell. |
| Move rows or columns | Select a cell and drag it, or press `Alt`+arrow keys. Up and down move its row, and left and right its column. |
| Delete rows or columns | Select whole rows or columns and press `Delete`. The boxes in those cells and the lines attached to them are deleted too. |
| Merge boxes | Select two touching boxes and press 'Merge Boxes' in the Properties panel |
| Detach cells | Select whole rows or columns and press 'Detach Cells' in the Properties panel |
| Tell an agent about the selection | `Ctrl+C` after selecting, then paste into the agent's chat |
| Copy the path of the open file | `Ctrl+C` with nothing selected |

Help → Usage in the app opens this document in the browser, or the [Korean document](README.ko.md) when the language of the editor is Korean. Without an internet connection, Help → Keyboard Shortcuts shows the shortcuts in the app, and `F1` shows a short usage guide. Typing an action or key in the search box at the top of the shortcuts window leaves only the matching shortcuts.

## Documentation

- [File Format](docs/File%20Format.md) — The structure of saved files and how to read the diagram notation

## Testing

At the root of the repository, check the types of the editor and the console sample, and run the draw.io conversion and document state tests in Electron. The tests need the Rack and TTC samples in the conventions submodule. `npm test` runs without showing a window.

```powershell
npm run typecheck
npm test
```

### Running the Editor without Showing It

When checking behavior that has no automated test by driving the editor from a script, run it without showing its window. It runs the built app, so run `npm run build` first. An opened file is saved automatically, so open a copy in place of the original. npm runs at the root of the repository, so relative file paths are relative to the root too.

```powershell
npm run build
```

```powershell
npm run start:hidden -- --remote-debugging-port=9333 $env:TEMP\check.ttd
```

- The window opens outside every monitor, does not take the focus and does not appear on the taskbar.
- Drawing and timers keep running though the window is not visible. Mouse and keyboard input can be sent and the screen captured through the Chrome DevTools Protocol on the remote debugging port. When running several editors, use a different port and `--user-data-dir` for each run.
- Settings such as the list of recent files are saved separately in `dist/tests/app-profile`. To use another folder, pass `--user-data-dir=<folder>` as well. When an editor already runs with the same folder, a new run hands its file over to that editor and quits.
- File dialogs and message boxes are not hidden, and the editor waits while they wait for an answer. 'Open Folder' and opening links also bring up File Explorer or the browser. Handle actions that open such windows in the script, or check them in a normal run.

## License

Distributed under the MIT License. See [LICENSE.md](LICENSE.md) for details.

The license notices of the open source packages in the app go into the installer with it. The following files are in the installation folder (`%LOCALAPPDATA%\Programs\twin-turbo-diagrams`).

- `LICENSE.txt` — The license of this app
- `licenses` folder — The list of packages bundled in the app, such as React, zustand and CodeMirror, and the full license text of each. It is the same as the [licenses](licenses/README.md) folder of the repository.
- `LICENSE.electron.txt`, `LICENSES.chromium.html` — The licenses of Electron and Chromium

The Obsidian plugin has its license and the license notices of its bundled packages at the top of `main.js`. The notices of the packages are the same as [THIRD-PARTY-LICENSES.md](src/obsidian/THIRD-PARTY-LICENSES.md) in the repository.

The `licenses` folder is rebuilt by `npm run build`, and `THIRD-PARTY-LICENSES.md` of the plugin by `npm run build:obsidian`, from the packages of the modules in each bundle. Do not edit them by hand; when the dependencies change, run both builds and commit the changed files along with them.
