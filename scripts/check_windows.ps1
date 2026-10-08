$ErrorActionPreference = 'Stop'
Write-Host '=== CARE FLOW Windows 환경 점검 ==='
Get-CimInstance Win32_OperatingSystem | Select-Object Caption, Version, OSArchitecture
Get-CimInstance Win32_Processor | Select-Object Name, NumberOfCores, NumberOfLogicalProcessors
Get-CimInstance Win32_ComputerSystem | Select-Object @{Name='RAM_GB';Expression={[math]::Round($_.TotalPhysicalMemory / 1GB, 1)}}
Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion
Get-PSDrive -PSProvider FileSystem | Select-Object Name, @{Name='Free_GB';Expression={[math]::Round($_.Free / 1GB, 1)}}
Write-Host 'GPU가 표시되어도 CUDA 사용 가능 여부는 별도 확인이 필요합니다. 기본 실행은 CPU입니다.'
