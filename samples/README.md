# Library Loan Diagram Samples

[한국어](README.ko.md)

The four samples cover a library loan, in which a member borrows one book. The class diagram shows the objects connected to a loan, the state diagram shows the states that one book copy goes through, the ERD shows the entities, attributes and relationships of the data that a loan needs, and the TTC sample divides the same subject by Rack sections and the rules of Twin Turbo Composition (TTC) to show the order in which a loan is handled and the direction of dependencies.

## Opening in the Editor

After [installing the editor](../README.md), double-click one of the files below in File Explorer. In a running editor, choose the file with `Ctrl+O`. The editor saves an opened file automatically with every change, so to keep the original, save a copy with `Ctrl+Shift+S` before editing and work on the copy.

### Class Diagram

In [class.ttd](class.ttd), follow the two solid lines from the green `Loan` to find the member and the book copy connected to one loan.

<img src="../docs/images/class.png" alt="Classes with Loan connecting Member and BookCopy, and BookCopy inheriting LibraryItem" width="900">

- Read each class from the top: name, attributes, then operations. `-` means private and `+` means public.
- One loan is connected to one member and one book copy. A member and a book copy may each have no loan history or many loans. The `1` and `0..*` at both ends of a line show this multiplicity.
- `LibraryItem`, which the hollow triangle points to, is the parent class of `BookCopy`.

When a class moves, its connecting lines to other classes adjust automatically, and the multiplicities attached to the lines follow them. The horizontal lines that divide attributes from operations are separate elements, so select them together to move them.

### State Diagram

In [state.ttd](state.ttd), follow the arrows from the filled circle to see how one book copy is registered and then loaned, returned, reserved and lost.

<img src="../docs/images/state.png" alt="State diagram that goes from the start mark to Available, back and forth between Available and On Loan, through Reserved, and from Lost through a choice mark to Available or the end mark" width="900">

- The filled circle is where the flow starts, the circle in a ring is where it ends, and the diamond is where it branches on a condition. After a search for a lost copy, the flow goes back to `Available` when it is `[found]`, and ends when it is `[not found]`.
- The text beside an arrow is the event that changes the state. `renew`, which leaves `On Loan` and comes back to it, shows that renewing a loan does not change the state.
- Arrows have memos too. Two arrows are labeled `check out`, but select the one leaving `Reserved` and the Properties panel shows a memo saying that only the member who reserved the copy can borrow it.
- `Available` and `On Loan` are titled boxes, and `entry /` in their content cells is what is done on entering the state. `check out` and `return`, which go both ways between the two states, are attached to the connection points of different cells so that they do not overlap.

### ERD

In [erd.ttd](erd.ttd), follow the lines on both sides of the green diamond `Loan` to find the member and the book copy joined by the loan relationship.

<img src="../docs/images/erd.png" alt="ERD in which Member and BookCopy are joined by the Loan relationship and BookCopy and Book by the Copy Of relationship, with attributes drawn as ellipses on each entity and relationship" width="900">

- A rectangle is an entity, a diamond is a relationship between entities, and an ellipse is an attribute. A relationship can have attributes too, as `Borrowed On` and `Due Date` show.
- An underlined attribute is a key that tells entities apart, and `Active Loans`, a dashed ellipse, is an attribute worked out from other data. Select it and the Properties panel shows a memo on how it is worked out.
- The marker at the end of a line shows how many of the entity that it touches take part in the relationship. A circle with a crow's foot is zero or many, and two bars are exactly one. A book has zero or many copies, and a copy belongs to exactly one book.
- Every line has 'Straight line' turned on. When an ellipse moves, its line follows while still pointing at the middle of the entity.

### Twin Turbo Composition

[ttc.ttd](ttc.ttd) divides two Rack sections with a horizontal line. Loan Desk at the top is the lower section that handles loans, and Library Core at the bottom is the upper section that defines members and items. The Units of Loan Desk may use the Units of Library Core, but not the other way around.

<img src="../docs/images/ttc.png" alt="LoanRequest, Checkout and Loan in the Loan Desk section above the horizontal line, and Member, LibraryItem, BookCopy, LoanPolicy, ItemStatus and IRenewable in the Library Core section below it" width="900">

The sample shows the notations of the [TTC convention](https://github.com/dove-creative/blackthunder-conventions/blob/main/conventions/03.2.%20Twin%20Turbo%20Composition%20%28TTC%29.md) in the following places.

| Notation | Place in the sample |
| --- | --- |
| Units and Components | `LoanRequest` has the attributes `Member` and `BookCopy` on its left and the action `Checkout` on its right. |
| Pointing by name | `Member` and `BookCopy` of `LoanRequest` point to the Units of the same names in Library Core without arrows. |
| Refinement | Downward arrows refine the `Checkout` action into the `Checkout` Unit and the `Status` attribute into the `ItemStatus` Unit. |
| Order and dependency | Inside the `Checkout` Unit, `Check Member`, `Check Book Copy` and `Create Loan` are joined by rightward arrows. |
| Inheritance by arrow | The rightward arrow from `LibraryItem` to `BookCopy` means that `BookCopy` inherits `LibraryItem`. |
| Inheritance by stacking | The `IRenewable` name row stacked on the title row of the `Loan` box means that `Loan` implements `IRenewable`. |
| Showing again with a dashed line | The dashed `IRenewable` row of the `Loan` box shows again the `IRenewable` defined in Library Core. |
| Bold names and underlines | Encapsulated objects such as `LoanRequest`, `Loan` and `Member` have bold names, and the static rules of `LoanPolicy` are underlined. |
| Values listed in the body | The body of `ItemStatus` lists `Available`, `On Loan`, `Reserved` and `Lost` directly. |

- Click `Checkout` or `Status` with `Ctrl` held to follow the internal link to the Unit that refines it.
- Select a Unit or Component to read its memo in the Properties panel. For example, the memo of `Check Member` says that it uses `Max Loans` of `LoanPolicy`. With nothing selected, the panel shows the memo of the whole file.
- The colors of the title rows only make the sections easier to tell apart, and carry no meaning in the convention. The dashed `IRenewable` row takes the color of Library Core, the section it comes from.

## Reading in the Console

Node.js 22.12 or later and npm are required. Install the dependencies with `npm ci` at the root of the repository, then open the interactive prompt with the following command.

```powershell
npm run sample
```

| Command | What it does |
| --- | --- |
| `class` | Prints the attributes and operations of the classes and the connections between classes with their multiplicities. |
| `state` | Prints the states and the transitions between them with the events that cause them. |
| `erd` | Prints the entities, attributes and relationships, and how many take part in each relationship. |
| `ttc` | Prints the attributes, actions and values of the Units in each Rack section, with refinement, order and dependency, and inheritance. |
| `help` | Shows the list of commands. |
| `exit` | Leaves the `sample>` prompt. |

To run a command only once, pass it as an argument at the root of the repository.

```powershell
npm run sample -- class
npm run sample -- state
npm run sample -- erd
npm run sample -- ttc
```

## Output

The console sample reads the four files with the same code as the editor. The build output goes to `dist/`, and the console commands neither change the sample files nor make separate output files.

The `class`, `state` and `erd` commands print the containment of boxes as indentation, and the connections between boxes with the labels and shapes of their lines. They add the kind of shape and the text styles to an ellipse or a diamond, and write how many take part in a relationship beside the entity, as in `[없거나 여럿]` (zero or many). Check the positions of separate horizontal lines in the editor.

The `ttc` command shows how an agent interprets the file. The file records only shapes and positions, so the meaning is read by the following rules.

- **Rack sections:** Horizontal lines outside boxes divide the sections, and the topmost text of each section is its name.
- **Attributes and actions:** When the content cell of a titled box has two columns, the Components in the left column (column 0 of `cell`) are attributes and those in the right column are actions. When the content cell has one column, its Components are listed as its composition, and text written directly in the content cell is listed as values.
- **Relationships:** A downward arrow to a top-level Unit is refinement, a rightward arrow within one Unit is order and dependency, and a rightward arrow between top-level Units is inheritance.
- **Name rows and stacking:** The low single-cell rows (30px or less) running down from the top of a box are name rows. The last name row is the name of the Unit, and the name rows above it are bases for inheritance. A separate Unit attached directly above without a gap is also read as a base for inheritance.
- **Dashed lines:** A dashed name row shows again the definition of the same name.

A `/` in the output marks a box path. For example, `LoanRequest / Checkout ↓ Checkout` means that the `Checkout` action inside `LoanRequest` was refined into a separate `Checkout` Unit.

```text
[1] Loan Desk (사용하는 구획: Library Core)
    LoanRequest (굵게)
        속성: Member (굵게), BookCopy (굵게)
        동작: Checkout
    Loan (굵게)
        기반: IRenewable (점선, Library Core의 정의를 다시 표시)
        속성: Borrowed On, Due Date
        동작: Renew
    ...

구체화
    LoanRequest / Checkout ↓ Checkout
    LibraryItem / Status ↓ ItemStatus
```
