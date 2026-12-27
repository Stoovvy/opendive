# Five-minute keyboard check

Use the expanded, idle command bar in standard desktop mode after setup. Start with an empty field and no reply playing. No account is needed. If setup is open, press Escape. Leave the microphone off.

Begin with the caret in the Command field. If focus is elsewhere, press Shift+Tab until the sun button, named Preferences, is focused. Then press Tab once to reach Command.

| Keys                                              | Expected focus and result                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Type `sample`                                     | Command field shows the text. The voice button changes to Run command.                     |
| Ctrl+A, Backspace (Command+A on Mac, then Delete) | Command field is empty. Start voice is available again.                                    |
| Shift+Tab                                         | Sun button, named Preferences.                                                             |
| Enter                                             | Controls open and the current mode has focus. No command runs.                             |
| Tab three times                                   | Hold to talk, then History, then Settings. Check the focused button before pressing Enter. |
| Enter                                             | Settings opens. No command runs.                                                           |
| Escape                                            | Settings closes. The caret returns to Command.                                             |
| Tab                                               | Start voice. Do not press Space or Enter. No audio or sharing should start.                |
| Shift+Tab                                         | Focus returns to Command without starting the microphone.                                  |

Record your OS, version and the first unexpected focus change. The automated companion in `npm run smoke` focuses the sun button programmatically before pressing Enter, then sends Chromium keyboard events in an isolated profile. A person using the keyboard needs the initial Shift+Tab from the Command field to reach the sun button. The automated check covers the controls, the Settings round trip and focus on Start voice without activating it. It does not test a physical keyboard or screen reader.
