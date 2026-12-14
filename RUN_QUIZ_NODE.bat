@echo off
setlocal
set "NODE_EXE=%~dp0runtime\node.exe"
if exist "%NODE_EXE%" goto run

set "NODE_EXE="
for /f "delims=" %%N in ('where node 2^>nul') do (
  "%%N" --version >nul 2>nul
  if not errorlevel 1 if not defined NODE_EXE set "NODE_EXE=%%N"
)

if not defined NODE_EXE (
  for /d %%D in ("%NVM_HOME%\installs\*" "%LOCALAPPDATA%\Author Software\nvm\installs\*") do (
    if exist "%%~fD\node.exe" (
      "%%~fD\node.exe" --version >nul 2>nul
      if not errorlevel 1 set "NODE_EXE=%%~fD\node.exe"
    )
  )
)

if not defined NODE_EXE (
  echo Khong tim thay Node.js co the chay. Hay cai Node.js hoac chon mot phien ban NVM.
  exit /b 1
)

:run
"%NODE_EXE%" "%~dp0%~1"
exit /b %errorlevel%
