using UnrealBuildTool;

public class BuildAndShoot : ModuleRules
{
	public BuildAndShoot(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

		PublicDependencyModuleNames.AddRange(new string[]
		{
			"Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput",
			"AIModule", "DeveloperSettings", "RenderCore", "Slate", "SlateCore"
		});
	}
}
