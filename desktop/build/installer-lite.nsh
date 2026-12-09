; ---------------------------------------------------------------------------
; BẢN LITE (BI-147) — chép từ installer.nsh, CHỈ khác khoá registry và nhãn menu.
; Lite là app riêng cài song song với Full; dùng chung khoá NabuCombine thì cài cái này sẽ ghi đè
; lệnh của cái kia (trỏ vào exe kia), và gỡ một bản sẽ xoá mất mục menu của bản còn lại.
; Giữ UTF-8 CÓ BOM (nhãn tiếng Việt). Mọi giải thích về MultiSelectModel / SHCTX nằm ở installer.nsh.
; ---------------------------------------------------------------------------

!define NABU_COMBINE_KEY "Software\Classes\SystemFileAssociations\.pdf\shell\NabuCombineLite"

!macro customInstall
  WriteRegStr SHCTX "${NABU_COMBINE_KEY}" "MUIVerb" "Gộp bằng Nabu PDF Lite"
  WriteRegStr SHCTX "${NABU_COMBINE_KEY}" "Icon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "${NABU_COMBINE_KEY}" "MultiSelectModel" "Player"
  WriteRegStr SHCTX "${NABU_COMBINE_KEY}\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" --nabu-combine "%1"'
!macroend

!macro customUnInstall
  ; Leaving this behind would keep a dead menu item pointing at a deleted exe.
  ; DeleteRegKey removes the `command` subkey with it.
  DeleteRegKey SHCTX "${NABU_COMBINE_KEY}"
!macroend
