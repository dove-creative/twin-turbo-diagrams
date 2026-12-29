# 도서 대출 다이어그램 예제

[English](README.md)

네 예제는 회원이 책 한 권을 빌리는 도서 대출을 다룬다. 클래스 다이어그램은 대출에 연결되는 객체를, 상태 다이어그램은 소장본 한 권이 거치는 상태를, ERD는 대출에 필요한 데이터의 개체, 속성과 관계를, TTC 예제는 같은 대상을 Rack 구획과 Twin Turbo Composition (TTC) 규칙으로 나누어 대출이 처리되는 순서와 의존 방향을 보여준다.

## 편집기에서 열기

[편집기를 설치](../README.ko.md)한 뒤 탐색기에서 아래 파일 중 하나를 두 번 클릭한다. 실행 중인 편집기에서는 `Ctrl+O`로 파일을 선택한다. 편집기는 연 파일을 고칠 때마다 자동으로 저장하므로, 원본을 유지하려면 고치기 전에 `Ctrl+Shift+S`로 사본을 저장하고 사본에서 작업한다.

### 클래스 다이어그램

[class.ttd](class.ttd)에서 초록색 `Loan`부터 두 실선을 따라가면 대출 한 건에 연결된 회원과 소장본을 찾을 수 있다.

<img src="../docs/images/class.ko.png" alt="Member와 BookCopy를 연결하는 Loan, LibraryItem을 상속하는 BookCopy 클래스" width="900">

- 각 클래스는 위에서부터 이름, 속성, 연산 순으로 읽는다. `-`는 비공개, `+`는 공개를 뜻한다.
- 대출 한 건에는 회원 한 명과 소장본 한 권이 연결된다. 회원과 소장본에는 각각 대출 이력이 없거나 여러 건 있을 수 있다. 선 양 끝의 `1`과 `0..*`가 이 다중성을 나타낸다.
- 빈 삼각형이 가리키는 `LibraryItem`은 `BookCopy`의 부모 클래스이다.

클래스를 옮기면 다른 클래스와의 연결선은 자동으로 조정되고, 선에 붙은 다중성도 선을 따라간다. 속성과 연산을 나누는 가로선은 독립된 요소이므로 함께 선택해 옮긴다.

### 상태 다이어그램

[state.ttd](state.ttd)에서 채운 원부터 화살표를 따라가면 소장본 한 권이 등록되어 대출, 반납, 예약과 분실을 거치는 과정을 볼 수 있다.

<img src="../docs/images/state.ko.png" alt="시작 표시에서 Available로, Available과 On Loan 사이를 오가고, Reserved를 거치거나, Lost에서 분기 표시를 지나 Available이나 종료 표시로 이어지는 상태 다이어그램" width="900">

- 채운 원은 흐름이 시작하는 곳, 이중 원은 끝나는 곳, 마름모는 조건에 따라 갈라지는 곳이다. 분실한 소장본을 찾아본 뒤 `[found]`이면 `Available`로 돌아가고, `[not found]`이면 끝난다.
- 화살표 옆의 글자는 상태를 바꾸는 사건이다. `On Loan`에서 나와 자기 자신으로 돌아오는 `renew`는 연장해도 상태가 그대로임을 나타낸다.
- 화살표에도 메모가 있다. `check out`이라고 적힌 두 화살표는 이름이 같지만, `Reserved`에서 나가는 쪽을 선택하면 예약한 회원만 빌려 갈 수 있다는 메모가 속성 패널에 보인다.
- `Available`과 `On Loan`은 제목 상자이고, 내용 칸의 `entry /`는 그 상태에 들어갈 때 하는 일이다. 두 상태를 오가는 `check out`과 `return`은 서로 다른 칸의 연결점에 이어 겹치지 않는다.

### ERD

[erd.ttd](erd.ttd)에서 초록색 마름모 `Loan`의 양쪽 선을 따라가면 대출 관계로 이어진 회원과 소장본을 찾을 수 있다.

<img src="../docs/images/erd.ko.png" alt="Member와 BookCopy가 Loan 관계로, BookCopy와 Book이 Copy Of 관계로 이어지고 각 개체와 관계에 타원으로 그린 속성이 붙은 ERD" width="900">

- 사각형은 개체, 마름모는 개체 사이의 관계, 타원은 속성이다. `Borrowed On`과 `Due Date`처럼 관계에도 속성이 붙을 수 있다.
- 밑줄 친 속성은 개체를 구별하는 키이고, 점선 타원인 `Active Loans`는 다른 데이터에서 구하는 속성이다. 선택하면 구하는 방법을 적은 메모가 속성 패널에 보인다.
- 선 끝의 모양은 자신이 닿은 개체가 관계에 몇이나 참여하는지를 나타낸다. 원과 까마귀발은 없거나 여럿, 막대 두 개는 정확히 하나이다. 책 한 종의 소장본은 없거나 여럿이고, 소장본 한 권은 정확히 한 종의 책에 속한다.
- 모든 선은 '직선으로 잇기'를 켠 선이다. 타원을 옮기면 선이 개체의 가운데를 향한 채 따라간다.

### Twin Turbo Composition

[ttc.ttd](ttc.ttd)는 가로선으로 두 Rack 구획을 나눈다. 위쪽 Loan Desk는 대출을 처리하는 하위 구획이고, 아래쪽 Library Core는 회원과 자료를 정의한 상위 구획이다. Loan Desk의 Unit은 Library Core의 Unit을 사용할 수 있지만, 반대 방향으로는 사용하지 않는다.

<img src="../docs/images/ttc.ko.png" alt="가로선 위 Loan Desk 구획의 LoanRequest, Checkout, Loan과 가로선 아래 Library Core 구획의 Member, LibraryItem, BookCopy, LoanPolicy, ItemStatus, IRenewable" width="900">

예제는 [TTC 컨벤션](https://github.com/dove-creative/blackthunder-conventions/blob/main/conventions/03.2.%20Twin%20Turbo%20Composition%20%28TTC%29.md)의 표현을 다음 위치에서 보여준다.

| 표현 | 예제의 위치 |
| --- | --- |
| Unit과 Component | `LoanRequest`의 왼쪽에 속성 `Member`, `BookCopy`가, 오른쪽에 동작 `Checkout`이 있다. |
| 이름으로 가리키기 | `LoanRequest`의 `Member`, `BookCopy`는 화살표 없이 Library Core의 같은 이름을 가진 Unit을 가리킨다. |
| 구체화 | 아래 방향 화살표가 `Checkout` 동작을 `Checkout` Unit으로, `Status` 속성을 `ItemStatus` Unit으로 구체화한다. |
| 선후·의존관계 | `Checkout` Unit 안에서 `Check Member`, `Check Book Copy`, `Create Loan`이 오른쪽 화살표로 이어진다. |
| 화살표로 잇는 상속 | `LibraryItem`에서 `BookCopy`로 향하는 오른쪽 화살표는 `BookCopy`가 `LibraryItem`을 상속한다는 뜻이다. |
| 붙여 배치하는 상속 | `Loan` 상자의 제목 칸 위에 쌓은 `IRenewable` 이름 칸은 `Loan`이 `IRenewable`을 구현한다는 뜻이다. |
| 점선으로 다시 표시하기 | `Loan` 상자의 점선 `IRenewable` 칸은 Library Core에 정의한 `IRenewable`을 다시 표시한 것이다. |
| 굵은 이름과 밑줄 | 캡슐화된 객체인 `LoanRequest`, `Loan`, `Member` 등은 이름을 굵게 표시하고, 정적 규칙인 `LoanPolicy`에는 밑줄을 긋는다. |
| 본문에 직접 나열한 값 | `ItemStatus` 본문에 `Available`, `On Loan`, `Reserved`, `Lost`를 직접 적는다. |

- `Ctrl`을 누른 채 `Checkout`이나 `Status`를 클릭하면 내부 링크를 따라 구체화한 Unit으로 이동한다.
- 각 Unit과 Component를 선택하면 속성 패널에서 메모를 읽을 수 있다. 예를 들어 `Check Member`의 메모는 `LoanPolicy`의 `Max Loans`를 사용한다고 설명한다. 아무것도 선택하지 않으면 파일 전체의 메모가 보인다.
- 제목 칸의 색은 구획을 구분하기 쉽게 칠한 것으로, 컨벤션의 의미는 없다. 점선 `IRenewable` 칸은 원래 구획인 Library Core의 색을 따른다.

## 콘솔에서 읽기

Node.js 22.12 이상과 npm이 필요하다. 저장소 루트에서 `npm ci`로 의존성을 설치한 뒤 다음 명령으로 대화형 프롬프트를 연다.

```powershell
npm run sample
```

| 명령 | 동작 |
| --- | --- |
| `class` | 클래스의 속성, 연산과 클래스 간 연결을 다중성과 함께 출력한다. |
| `state` | 상태와 상태 간 전이를 전이를 일으키는 사건과 함께 출력한다. |
| `erd` | 개체, 속성과 관계, 관계에 참여하는 수를 출력한다. |
| `ttc` | Rack 구획별 Unit의 속성, 동작, 값과 구체화, 선후·의존관계, 상속을 출력한다. |
| `help` | 명령 목록을 표시한다. |
| `exit` | `sample>` 프롬프트를 종료한다. |

한 번만 실행하려면 저장소 루트에서 명령을 인자로 전달한다.

```powershell
npm run sample -- class
npm run sample -- state
npm run sample -- erd
npm run sample -- ttc
```

## 출력

콘솔 예제는 편집기와 같은 코드로 네 파일을 읽는다. 빌드 결과는 `dist/`에 생성되며, 콘솔 명령은 예제 파일을 수정하거나 별도 결과 파일을 만들지 않는다.

`class`, `state`와 `erd` 명령은 상자의 포함관계를 들여쓰기로, 상자 사이의 연결을 선 글자와 선 모양과 함께 출력한다. 타원과 마름모에는 도형의 종류와 글자 스타일을 덧붙이고, 관계에 참여하는 수는 `[없거나 여럿]`처럼 개체 옆에 적는다. 독립된 가로선의 위치는 편집기에서 확인한다.

`ttc` 명령은 에이전트가 파일을 해석하는 방식을 보여준다. 파일에는 모양과 위치만 기록되므로 다음 기준으로 의미를 읽는다.

- **Rack 구획:** 상자 밖의 수평선으로 구획을 나누고, 각 구획의 맨 위 텍스트를 구획 이름으로 쓴다.
- **속성과 동작:** 제목 상자의 내용 칸이 두 열이면 왼쪽 열(`cell`의 열이 0)에 든 Component는 속성, 오른쪽 열은 동작이다. 내용 칸이 한 열이면 Component를 구성으로 나열하고, 내용 칸에 직접 쓴 글자는 값으로 나열한다.
- **관계:** 최상위 Unit으로 향하는 아래 방향 화살표는 구체화, 같은 Unit 안의 오른쪽 화살표는 선후·의존관계, 최상위 Unit 사이의 오른쪽 화살표는 상속이다.
- **이름 칸과 붙여 배치:** 상자 위쪽에서부터 이어지는 한 칸짜리 낮은 행(30px 이하)이 이름 칸이다. 마지막 이름 칸이 Unit의 이름이고, 그 위의 이름 칸은 상속의 기반이다. 간격 없이 바로 위에 붙은 별도의 Unit도 상속의 기반으로 읽는다.
- **점선:** 점선 이름 칸은 같은 이름의 정의를 다시 표시한 것이다.

출력의 `/`는 상자 경로를 나타낸다. 예를 들어 `LoanRequest / Checkout ↓ Checkout`은 `LoanRequest` 안의 `Checkout` 동작을 별도의 `Checkout` Unit으로 구체화했다는 뜻이다.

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
