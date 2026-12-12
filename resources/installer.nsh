!macro customInstall
    # Quote both paths, including the spaces in the executable name.
    WriteRegStr SHELL_CONTEXT "Software\Classes\TwinTurboDiagrams.Document\shell\open\command" "" '"$appExe" "%1"'
    System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
    # The builder removes the ProgID but leaves the extension's default value.
    ReadRegStr $0 SHELL_CONTEXT "Software\Classes\.ttd" ""
    ${If} $0 == "TwinTurboDiagrams.Document"
        DeleteRegValue SHELL_CONTEXT "Software\Classes\.ttd" ""
    ${EndIf}
!macroend
