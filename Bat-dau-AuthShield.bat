@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "ERRORLEVEL="
cd /d "%~dp0"
if errorlevel 1 goto local_folder_required
if not exist "scripts\launch_demo.py" goto extract_required

rem These settings keep both generations of the Python launcher from installing Python.
set "PYLAUNCHER_ALLOW_INSTALL="
set "PYLAUNCHER_DRYRUN="
set "PYTHON_MANAGER_AUTOMATIC_INSTALL=false"
set "AS_PY_PROBE=import platform,struct,sys; sys.exit(0 if sys.version_info[:2] in ((3,12),(3,13)) and struct.calcsize('P') == 8 and platform.machine().lower() in ('amd64','x86_64') else 1)"

where.exe py.exe >nul 2>&1
if errorlevel 1 goto find_python
py.exe -3.13 -c "%AS_PY_PROBE%" >nul 2>&1
if not errorlevel 1 goto run_py313
py.exe -3.12 -c "%AS_PY_PROBE%" >nul 2>&1
if not errorlevel 1 goto run_py312

:find_python
for /f "usebackq delims=" %%P in (`where.exe python.exe 2^>nul`) do (
    set "AS_PY_EXE=%%P"
    call :probe_python
    if not errorlevel 1 goto run_python
)
goto missing_python

:probe_python
rem An unconfigured Microsoft Store alias can open the Store instead of Python.
if /I "%AS_PY_EXE%"=="%LOCALAPPDATA%\Microsoft\WindowsApps\python.exe" exit /b 1
"%AS_PY_EXE%" -c "%AS_PY_PROBE%" >nul 2>&1
exit /b %ERRORLEVEL%

:run_py313
py.exe -3.13 "scripts\launch_demo.py" %*
set "AS_EXIT=%ERRORLEVEL%"
goto finish

:run_py312
py.exe -3.12 "scripts\launch_demo.py" %*
set "AS_EXIT=%ERRORLEVEL%"
goto finish

:run_python
"%AS_PY_EXE%" "scripts\launch_demo.py" %*
set "AS_EXIT=%ERRORLEVEL%"
goto finish

:missing_python
echo [LOI] Khong tim thay Python 3.12 hoac 3.13 ban Windows x64.
echo Cai tu https://www.python.org/downloads/windows/ va chon Add Python to PATH.
where.exe node.exe >nul 2>&1
if errorlevel 1 echo [THIEU] Node.js. Tai tu https://nodejs.org/ .
where.exe npm.cmd >nul 2>&1
if errorlevel 1 echo [THIEU] npm. Cai Node.js kem npm va kiem tra PATH.
where.exe docker.exe >nul 2>&1
if errorlevel 1 echo [THIEU] Docker. Tai Docker Desktop tu https://www.docker.com/products/docker-desktop/ .
echo Mo lai cua so va chay file nay sau khi cai xong.
set "AS_EXIT=1"
goto finish

:local_folder_required
echo [LOI] Khong mo duoc thu muc AuthShield. Hay giai nen ZIP vao o dia tren may.
set "AS_EXIT=1"
goto finish

:extract_required
echo [LOI] Thieu scripts\launch_demo.py. Hay giai nen toan bo ZIP truoc khi bam dup.
set "AS_EXIT=1"

:finish
if "%AS_EXIT%"=="0" exit /b 0
if "%~1"=="" (
    echo(
    echo Bam phim bat ky de dong cua so.
    pause >nul
)
exit /b %AS_EXIT%
