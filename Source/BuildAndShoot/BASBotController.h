#pragma once

#include "CoreMinimal.h"
#include "AIController.h"
#include "BASBotController.generated.h"

class ABASCharacter;

/**
 * Medium-difficulty bot: wanders, engages the nearest visible enemy with reaction delay and aim error,
 * fires in bursts, strafes, and draws a wall (two clicks, same rules as the player) when shot.
 */
UCLASS()
class BUILDANDSHOOT_API ABASBotController : public AAIController
{
	GENERATED_BODY()

public:
	ABASBotController();

	virtual void Tick(float DeltaSeconds) override;
	virtual void UpdateControlRotation(float DeltaTime, bool bUpdatePawn = true) override {}

	void OnDamaged(ABASCharacter* Attacker);

protected:
	virtual void OnPossess(APawn* InPawn) override;

private:
	ABASCharacter* Me() const;
	bool CanSee(const ABASCharacter* Other, FVector& OutAimPoint, bool bHead) const;
	void UpdateTarget(float Now);
	void TickAim(float DeltaSeconds, float Now);
	void TickFire(float Now);
	void TickMove(float Now);
	void TickWallDraw(float DeltaSeconds, float Now);
	void TurnTowards(const FRotator& Desired, float DeltaSeconds, float Speed);
	void ResetState();

	TWeakObjectPtr<ABASCharacter> Target;
	float NextTargetCheck = 0.f;
	float TargetAcquiredTime = 0.f;
	FRotator AimError = FRotator::ZeroRotator;
	float NextAimErrorTime = 0.f;
	bool bAimHead = false;

	bool bBursting = false;
	int32 BurstShotsLeft = 0;
	int32 AmmoAtLastTick = 0;
	float NextBurstTime = 0.f;

	FVector WanderGoal = FVector::ZeroVector;
	float StrafeSign = 1.f;
	float NextStrafeSwitch = 0.f;
	float HideUntil = 0.f;
	float NextJumpRoll = 0.f;

	// Wall drawing: 0 = idle, 1 = turning to first corner, 2 = dragging to second corner
	int32 DrawStage = 0;
	float DrawStageStart = 0.f;
	float LastWallTime = -100.f;
	FRotator DrawFirstRot;
	FRotator DrawSecondRot;
	float DrawSide = 1.f;
	TWeakObjectPtr<ABASCharacter> DrawAgainst;
};
