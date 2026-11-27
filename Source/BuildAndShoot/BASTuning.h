#pragma once

#include "CoreMinimal.h"
#include "Engine/DeveloperSettings.h"
#include "BASTuning.generated.h"

/**
 * Every tunable gameplay number lives here. Values are read from
 * Config/DefaultGame.ini, section [/Script/BuildAndShoot.BASTuning].
 * Units: cm, cm/s, degrees, seconds.
 */
UCLASS(Config = Game, DefaultConfig, meta = (DisplayName = "BuildAndShoot Tuning"))
class BUILDANDSHOOT_API UBASTuning : public UDeveloperSettings
{
	GENERATED_BODY()

public:
	static const UBASTuning& Get() { return *GetDefault<UBASTuning>(); }

	// ---------- Player ----------
	UPROPERTY(Config, EditAnywhere, Category = "Player") float MaxHealth = 100.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float BodyDamage = 17.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float HeadDamage = 34.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float RespawnDelay = 2.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float SpawnProtectionTime = 2.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float PitchUpLimit = 80.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float PitchDownLimit = 70.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float FieldOfView = 90.f;
	UPROPERTY(Config, EditAnywhere, Category = "Player") float MouseSensitivity = 1.f;
	UPROPERTY(Config, EditAnywhere, Category = "Touch") float TouchLookSensitivity = 0.15f;
	UPROPERTY(Config, EditAnywhere, Category = "Touch") float TouchSprintThreshold = 0.9f;

	// ---------- Rifle ----------
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") int32 MagazineSize = 30;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float RoundsPerMinute = 600.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float ReloadTime = 2.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float Range = 20000.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadStill = 0.15f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadCrouchStill = 0.08f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadMoving = 1.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadSprintAirSlide = 3.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadBloomPerShot = 0.15f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadBloomMax = 1.5f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float SpreadBloomRecovery = 4.f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float RecoilPitchPerShot = 0.45f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float RecoilYawRandom = 0.2f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float RecoilRecoveryDelay = 0.12f;
	UPROPERTY(Config, EditAnywhere, Category = "Rifle") float RecoilRecoverySpeed = 8.f;

	// ---------- Movement ----------
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float WalkSpeed = 450.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float SprintSpeed = 700.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float CrouchSpeed = 250.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float JumpHeight = 100.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float AirControl = 0.25f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float SlideStartSpeed = 1000.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float SlideDistance = 400.f;
	UPROPERTY(Config, EditAnywhere, Category = "Movement") float SlideCooldown = 1.f;

	// ---------- Wall ----------
	UPROPERTY(Config, EditAnywhere, Category = "Wall") float WallDrawDistance = 150.f;
	UPROPERTY(Config, EditAnywhere, Category = "Wall") float WallMinArea = 1000.f;
	UPROPERTY(Config, EditAnywhere, Category = "Wall") float WallThickness = 3.f;

	// ---------- Bots ----------
	UPROPERTY(Config, EditAnywhere, Category = "Bots") int32 BotCount = 7;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotReactionTime = 0.35f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotAimErrorDeg = 2.f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotTurnSpeed = 300.f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") int32 BotBurstMin = 3;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") int32 BotBurstMax = 8;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotBurstPauseMin = 0.25f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotBurstPauseMax = 0.6f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotSightRange = 4000.f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotWallChance = 0.6f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotWallMinInterval = 3.f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotWallDrawTime = 0.5f;
	UPROPERTY(Config, EditAnywhere, Category = "Bots") float BotHeadAimChance = 0.2f;
};
