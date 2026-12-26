# AGENTS

## 참조 문서

- 작업 시작 전에 `README.md`와 `docs`에서 작업과 관련된 문서를 확인한다.
- 공통 컨벤션과 작업 지침은 `guidelines/blackthunder-conventions`에 있다. 해당 경로가 없거나 비어 있으면 서브모듈이 초기화되지 않았을 수 있으므로 사용자에게 알린다.
- 코드 작업 시 공통 규칙도 함께 수록된 해당 언어의 컨벤션을 기본 문서로 읽는다. 언어별 문서는 아래 개발 언어별 추가 확인을 따른다.
- 언어별 문서가 없는 C 계열 언어는 `guidelines/blackthunder-conventions/conventions/02.1. dove CF Convention.md`를 기본 문서로 읽는다. 그 밖의 언어별 문서가 없는 언어나 언어 간 공통 기준은 `guidelines/blackthunder-conventions/conventions/02. dove Common Convention.md`를 참고한다.
- 코드 컨벤션의 적용 우선순위는 프로젝트 지침·설정 → 언어별 컨벤션 → C 계열 컨벤션 → 공통 컨벤션이다.
- 문서 작업 시 별도 지침이 없다면 `guidelines/blackthunder-conventions/conventions/01. dove Documentation Convention.md`를 따른다.
- 다이어그램 작업 시 `guidelines/blackthunder-conventions/conventions/03. dove Diagram Convention.md`를 따른다.
- 작업 유형에 해당하는 구체적인 지침이 `guidelines/blackthunder-conventions/instructions`에 있으면 해당 지침을 따른다.
- 필요한 문서만 읽고 프로젝트와 관계없는 규칙을 임의로 적용하지 않는다.

## 언어

- 한국어로 대화할 때는 존댓말을 사용한다.
- 코드 내 주석은 영어를 사용한다.
- Git 커밋 제목은 영어를 사용한다.
- 문서는 영어판을 대표 문서(`README.md`, `docs/File Format.md`)로, 한국어판을 `.ko.md`(`README.ko.md`, `docs/File Format.ko.md`)로 함께 둔다. 한쪽을 고치면 `guidelines/blackthunder-conventions/instructions/번역.md`에 따라 다른 쪽도 같은 구조로 고친다.
- 편집기 화면의 문구는 한국어와 영어로 제공한다. 문구를 더하거나 고칠 때는 `src/renderer/src/i18n/ko.ts`와 `en.ts`를, 메인 프로세스의 대화 상자는 `src/main/messages.ts`의, 옵시디언 플러그인이 편집기 밖에 보이는 문구는 `src/obsidian/messages.ts`의 두 언어를 함께 고친다.

## 파일 형식

- Markdown과 프로젝트에서 문법·스키마·의미 규칙을 정의한 구조화 문서는 해당 규칙에 따라 수정할 수 있다. 익숙하지 않은 형식은 규격을 먼저 확인한다. 사람이 직접 관리하는 `.drawio`, `.ai` 등의 범용 문서 파일은 수정하지 않는다.
- `.ttd`를 다룰 때는 `docs/File Format.ko.md`를 먼저 확인한다. 편집기는 상자의 포함관계, 좌표와 선의 연결을 기록한다. Rack과 TTC의 의미를 해석할 때는 `guidelines/blackthunder-conventions/conventions`의 `03.1. Rack.md`와 `03.2. Twin Turbo Composition (TTC).md`를 참고한다.
- 새로 작성하거나 수정하는 텍스트 파일의 줄 끝은 `LF`로 유지한다.
- 일부 코드 파일은 UTF-8이 아닐 수 있다. `apply_patch`가 `invalid utf-8 sequence`로 실패하면 PowerShell이나 .NET에서 기존 인코딩으로 읽은 뒤 필요한 범위만 UTF-8로 저장한다.

## 검증

- 별도 요청이 없다면 변경 규모에 맞춰 검증 범위를 정한다.
    - 문서 변경은 제목 단계, 상대 링크, 코드 펜스와 줄 끝을 확인한다.
    - 이름 변경처럼 동작이 바뀌지 않는 코드 변경은 빌드로 확인하고 테스트는 실행하지 않는다.
    - 동작이 바뀌는 변경은 변경 범위에 해당하는 테스트만 실행한다.
    - 여러 모듈에 걸친 변경, 공개 API 변경, 빌드 설정·의존성 변경, 릴리스·패키징 작업은 전체 테스트를 실행한다.

- 저장소 루트에서 타입 검사는 `npm run typecheck`로, 앱 빌드는 `npm run build`로, 옵시디언 플러그인 빌드는 `npm run build:obsidian`으로 실행한다. 자동 테스트가 없는 동작은 관련 예제나 편집 화면에서 확인하고 확인 범위를 밝힌다.
- 편집 화면을 스크립트로 조작해 확인할 때는 `npm run start:hidden`으로 창을 화면에 띄우지 않고 실행한다. 사용 방법은 `README.ko.md`의 '화면에 띄우지 않고 편집기 실행하기'를 따른다.
- Windows x64 설치 파일은 `npm run package`로 만든다. 저장소 루트의 `TwinTurboDiagrams-Setup.exe`가 배포용 설치 파일이다.
- 저장 형식을 변경할 때는 `docs/File Format.md`, `docs/File Format.ko.md`와 `samples`의 예제가 현재 읽기·쓰기 동작과 일치하는지 확인한다.
- 실행 시간이 길거나 외부 서비스·장비가 필요한 테스트는 먼저 사용자에게 확인한다.

## 개발 언어별 추가 확인

### TypeScript

- TypeScript와 TSX 코드 작업 시 `guidelines/blackthunder-conventions/conventions/02.1. dove CF Convention.md`를 기본 문서로 읽는다.
- Electron의 메인 프로세스와 프리로드는 `tsconfig.node.json`, React 렌더러는 `tsconfig.web.json`, 옵시디언 플러그인은 `tsconfig.obsidian.json`, 콘솔 예제는 `samples/tsconfig.json`의 설정을 따른다.
