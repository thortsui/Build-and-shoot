using UnrealBuildTool;

public class BuildAndShootTarget : TargetRules
{
	public BuildAndShootTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Game;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("BuildAndShoot");
	}
}
