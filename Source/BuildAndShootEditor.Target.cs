using UnrealBuildTool;

public class BuildAndShootEditorTarget : TargetRules
{
	public BuildAndShootEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("BuildAndShoot");
	}
}
