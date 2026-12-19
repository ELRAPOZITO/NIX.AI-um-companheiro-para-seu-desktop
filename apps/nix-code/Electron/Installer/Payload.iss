#ifndef Payload
  #error Informe a pasta do NIX Amber portátil.
#endif
#ifndef Output
  #error Informe a pasta de compilação.
#endif
#ifndef Revision
  #error Informe a revisão do aplicativo.
#endif
[Setup]
AppId={code:InstallAppId}
AppName=Nix & Amber
AppVersion=0.1.0
AppVerName={code:ShortcutName} 0.1.0 ({#Revision})
AppPublisher=NIX
DefaultDirName={localappdata}\Programs\NIX Amber
UsePreviousAppDir=no
UsePreviousLanguage=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64os
ArchitecturesInstallIn64BitMode=x64os
DisableProgramGroupPage=yes
OutputDir={#Output}
OutputBaseFilename=payload
UninstallDisplayIcon={app}\NIX Amber.exe
Compression=lzma2/normal
SolidCompression=yes
CloseApplications=no
RestartApplications=no
DisableStartupPrompt=yes
WizardStyle=modern

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na área de trabalho"; Flags: unchecked

[Files]
Source: "{#Payload}\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion

[Icons]
Name: "{userprograms}\{code:ShortcutName}"; Filename: "{app}\NIX Amber.exe"; WorkingDir: "{app}"
Name: "{userdesktop}\{code:ShortcutName}"; Filename: "{app}\NIX Amber.exe"; WorkingDir: "{app}"; Tasks: desktopicon

[Code]
var
  ProgressFile: String;
  LastPercent: Integer;

procedure InitializeWizard;
begin
  ProgressFile := ExpandConstant('{param:NIXProgressFile|}');
  LastPercent := -1;
end;

procedure CurInstallProgressChanged(CurProgress, MaxProgress: Integer);
var
  Percent: Integer;
begin
  if (ProgressFile = '') or (MaxProgress <= 0) then
    Exit;
  Percent := (Int64(CurProgress) * 100) div MaxProgress;
  if Percent > LastPercent then
    if SaveStringToFile(ProgressFile, AnsiString(IntToStr(Percent) + #13#10), True) then
      LastPercent := Percent;
end;

function LocationKey: String;
begin
  Result := ExpandConstant('{param:NIXLocation|}');
end;

function InstallAppId(Param: String): String;
begin
  Result := '{E3496EC3-D829-4487-AF57-6E3A696650F1}';
  if LocationKey <> '' then
    Result := Result + '-' + LocationKey;
end;

function ShortcutSuffix: String;
begin
  Result := '';
  if LocationKey <> '' then
    Result := ' (' + LocationKey + ')';
end;

function ShortcutName(Param: String): String;
begin
  Result := 'Nix & Amber' + ShortcutSuffix;
end;

procedure RemoveLegacyShortcut(const Parent: String);
var
  Path: String;
  Shell, Shortcut: Variant;
begin
  Path := AddBackslash(Parent) + 'NIX Amber Electron' + ShortcutSuffix + '.lnk';
  if not FileExists(Path) then
    Exit;
  try
    Shell := CreateOleObject('WScript.Shell');
    Shortcut := Shell.CreateShortcut(Path);
    if CompareText(Shortcut.TargetPath, ExpandConstant('{app}\NIX Amber Electron.exe')) = 0 then
      DeleteFile(Path);
  except
    Log('Não foi possível remover o atalho anterior do NIX Amber.');
  end;
end;

procedure MigrateBrandShortcut(const Parent: String);
var
  OldPath, NewPath: String;
  Shell, Shortcut: Variant;
begin
  OldPath := AddBackslash(Parent) + 'NIX Amber' + ShortcutSuffix + '.lnk';
  NewPath := AddBackslash(Parent) + ShortcutName('') + '.lnk';
  if not FileExists(OldPath) then Exit;
  try
    Shell := CreateOleObject('WScript.Shell');
    Shortcut := Shell.CreateShortcut(OldPath);
    if CompareText(Shortcut.TargetPath, ExpandConstant('{app}\NIX Amber.exe')) <> 0 then Exit;
    if FileExists(NewPath) then begin
      Shortcut := Shell.CreateShortcut(NewPath);
      if CompareText(Shortcut.TargetPath, ExpandConstant('{app}\NIX Amber.exe')) = 0 then DeleteFile(OldPath);
    end else RenameFile(OldPath, NewPath);
  except
    Log('Atalho anterior preservado.');
  end;
end;

procedure CurStepChanged(Step: TSetupStep);
begin
  if Step = ssPostInstall then begin
    MigrateBrandShortcut(ExpandConstant('{userprograms}'));
    MigrateBrandShortcut(ExpandConstant('{userdesktop}'));
    RemoveLegacyShortcut(ExpandConstant('{userprograms}'));
    RemoveLegacyShortcut(ExpandConstant('{userdesktop}'));
  end;
end;
