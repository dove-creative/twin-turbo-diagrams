# Twin Turbo Diagrams

Twin Turbo Diagrams는 UML 클래스 다이어그램, Rack, Twin Turbo Composition (TTC)을 그리고 사람과 에이전트가 함께 읽을 수 있는 JSON 파일로 저장하는 데스크톱 편집기이다.

편집기는 상자의 포함관계와 위치, 선이 잇는 대상과 끝 모양을 기록한다. 아래 그림에서 가로선은 대출을 처리하는 Loan Desk 구획과 그 구획이 사용하는 Library Core 구획을 나누고, `LoanRequest` 안의 `Checkout`은 아래쪽의 같은 이름을 가진 상자와 화살표로 이어진다. 에이전트는 이 배치와 Rack, TTC 규칙을 함께 읽어 의존 방향과 대출 동작이 어떤 단계로 나뉘는지 파악할 수 있다.

<img src="docs/images/preview.png" alt="가로선으로 나눈 Loan Desk와 Library Core 구획, LoanRequest의 Checkout 동작을 세 단계로 구체화한 TTC 편집 화면" width="900">

## 주요 기능

- **배치와 포함관계** — 왼쪽 도형 패널에서 제목 상자, 상자, 텍스트, 선을 끌어 놓는다. 내부 상자를 옮기면 부모 상자와 세로 구분선이 한 칸 여백을 유지하도록 조정된다.
- **연결과 맞춤** — 상자 가장자리의 연결점을 끌어 화살표를 잇는다. 상자의 위치와 크기는 10픽셀 격자에 맞춰지고, 연결선은 위치에 따라 직각으로 꺾인다.
- **선과 상자 서식** — 선 양 끝의 모양과 크기를 정하고 상자 이름을 굵게 표시하거나 밑줄을 긋는다. 점선 테두리와 투명 배경을 쓸 수 있고, 제목과 본문의 배경색을 따로 정할 수 있다.
- **메모와 링크** — 오른쪽 속성 패널에서 마크다운 메모를 작성하고 웹 주소, 파일 또는 같은 다이어그램의 다른 상자를 연결한다.
- **파일 저장** — `.ttd.json`에 포함관계를 중첩된 상자로, 위치를 절대 좌표로 기록한다. 연결선에는 양 끝의 상자 ID와 화면에 그린 경로가 남는다.
- **자동 저장과 파일 감시** — 한 번 저장한 파일은 고칠 때마다 1초 뒤 자동으로 저장된다. 에이전트 같은 다른 프로그램이 파일을 바꾸면 화면에 바로 다시 읽어 오고, 편집기에 저장하지 않은 변경 사항이 있으면 어느 쪽을 남길지 묻는다.

## 요구 사항과 설치

Windows x64용 `TwinTurboDiagrams.exe`가 있으면 설치 없이 실행할 수 있다. 다른 운영체제에서의 동작은 확인하지 않았다.

### 소스에서 실행

Node.js 22.12 이상과 npm이 필요하다. 저장소 루트에서 다음 명령을 실행한다.

```powershell
git submodule update --init --recursive
npm ci
npm run dev
```

첫 명령은 Rack과 TTC 규칙이 담긴 컨벤션 서브모듈을 준비한다. `npm run dev`는 개발 모드로 편집기를 연다. 빌드한 앱을 실행하려면 `npm run build` 후 `npm start`를 실행한다.

### Windows 포터블 실행 파일 만들기

```powershell
npm run package
```

실행 파일은 저장소 루트에 `TwinTurboDiagrams.exe`로 생성된다. 빌드 중간 결과물은 `dist/`에 남는다. 코드 서명 없이 빌드한 파일은 처음 실행할 때 Windows SmartScreen 경고가 표시될 수 있다.

## 빠른 시작

1. 편집기에서 `Ctrl+O`를 누르고 [도서 대출 TTC 예제](samples/ttc.ttd.json)를 연다.
2. `LoanRequest` 오른쪽의 `Checkout`을 선택해 속성 패널에서 메모를 읽는다.
3. `Ctrl`을 누른 채 같은 상자를 클릭한다. 아래쪽 `Checkout`이 선택되고 화면 중앙으로 이동한다.
4. `Ctrl+Shift+S`로 사본을 저장한 뒤 `Create Loan`을 선택해 메모를 고친다. 열린 파일은 고칠 때마다 자동으로 저장되므로, 사본을 먼저 저장해야 예제 파일이 그대로 남는다.

[클래스 다이어그램](samples/class.ttd.json)을 열면 마지막 단계에서 만든 대출 기록이 회원과 소장본을 어떻게 연결하는지 볼 수 있다.

### 최근 파일 다시 열기

파일 메뉴의 '최근 파일'에는 열거나 저장한 다이어그램이 최신순으로 최대 10개까지 표시된다. 같은 이름의 파일은 아래에 표시된 폴더 경로로 구분한다. 각 항목 오른쪽의 ×를 누르면 해당 항목만 지우고, '목록 비우기'를 누르면 전체 기록을 지운다. 원본 파일은 그대로 남는다.

Windows 포터블 앱에서는 작업 표시줄의 Twin Turbo Diagrams 아이콘을 마우스 오른쪽 버튼으로 클릭해 최근 파일을 새 창에서 열 수 있다. Windows에서 최근 항목 표시를 제한한 경우에도 편집기의 파일 메뉴를 사용할 수 있다.

### 콘솔에서 예제 읽기

의존성을 설치한 뒤 저장소 루트에서 `npm run sample`을 실행하면 `sample>` 프롬프트가 열린다. 한 번만 읽으려면 다음 명령 중 하나를 실행한다.

```powershell
npm run sample -- class
npm run sample -- ttc
```

`class`는 상자의 포함관계와 연결을, `ttc`는 Rack 구획과 TTC 관계를 위치에서 읽어 출력한다. [예제 사용법](samples/README.md)에서 두 화면과 명령 목록, 예제가 보여주는 TTC 표현을 확인할 수 있다.

### 자주 쓰는 조작

| 조작 | 방법 |
| --- | --- |
| 도형 추가 | `1` 상자, `2` 제목 상자, `3` 텍스트, `4` 선 |
| 도구 | `V` 선택, `H` 화면 이동, `A` 화살표, `L` 선 |
| 화면 이동과 확대 | 휠로 확대·축소, `Space`나 휠 버튼을 누른 채 끌어 이동, `Shift`+휠로 가로 이동, `Ctrl+Shift+H` 전체 보기 |
| 글자 고치기 | 상자를 두 번 누르기, `Enter`, `F2` |
| 텍스트 추가 | 빈 곳이나 제목 상자의 내용 영역을 두 번 누르기 |
| 부모 밖이나 구분선 너머로 옮기기 | `Ctrl`을 누른 채 끌기 |
| 수평·수직 선 | 선을 그릴 때 `Shift` |
| 링크 열기 | `Ctrl`을 누른 채 상자 누르기 |
| 편집 | `Ctrl+Z` / `Ctrl+Y`, `Ctrl+C` / `Ctrl+V`, `Ctrl+D`, `Delete`, 방향키 |

전체 사용법과 단축키는 앱의 도움말 메뉴에서 볼 수 있다. `F1`을 눌러도 사용법이 열린다.

## 문서

- [파일 형식](docs/파일%20형식.md) — 저장 파일의 구조와 다이어그램 표기를 읽는 방법
- [Rack](guidelines/blackthunder-conventions/conventions/03.1.%20Rack.md) — 의존관계에 따라 구획을 나누는 기준
- [Twin Turbo Composition (TTC)](guidelines/blackthunder-conventions/conventions/03.2.%20Twin%20Turbo%20Composition%20%28TTC%29.md) — Unit과 Component의 배치와 화살표의 의미

## 테스트

자동 테스트는 아직 없다. 편집기와 콘솔 예제의 TypeScript 타입은 저장소 루트에서 다음 명령으로 검사한다.

```powershell
npm run typecheck
```
