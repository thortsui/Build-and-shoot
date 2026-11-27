#include "BASBotController.h"
#include "BuildAndShoot.h"
#include "BASArena.h"
#include "BASCharacter.h"
#include "BASTuning.h"
#include "EngineUtils.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"

ABASBotController::ABASBotController()
{
	bWantsPlayerState = true;
	bSetControlRotationFromPawnOrientation = false;
	PrimaryActorTick.bCanEverTick = true;
}

ABASCharacter* ABASBotController::Me() const
{
	return Cast<ABASCharacter>(GetPawn());
}

void ABASBotController::OnPossess(APawn* InPawn)
{
	Super::OnPossess(InPawn);
	ResetState();
	SetControlRotation(InPawn->GetActorRotation());
}

void ABASBotController::ResetState()
{
	Target = nullptr;
	bBursting = false;
	DrawStage = 0;
	HideUntil = 0.f;
	WanderGoal = FVector(FMath::FRandRange(-2000.f, 2000.f), FMath::FRandRange(-2000.f, 2000.f), 0.f);
}

void ABASBotController::OnDamaged(ABASCharacter* Attacker)
{
	const UBASTuning& T = UBASTuning::Get();
	ABASCharacter* C = Me();
	const float Now = GetWorld()->GetTimeSeconds();
	if (!C || !Attacker || C->IsDead() || DrawStage != 0 || C->IsDrawing() || C->IsReloading())
	{
		return;
	}
	if (!Target.IsValid())
	{
		Target = Attacker;
		TargetAcquiredTime = Now;
	}
	if (Now - LastWallTime < T.BotWallMinInterval || FMath::FRand() > T.BotWallChance)
	{
		return;
	}

	// Plan the two corners: first corner up and to one side of the attacker, second corner
	// dragged across so the attacker's line of fire passes through the rectangle.
	DrawAgainst = Attacker;
	DrawSide = FMath::RandBool() ? 1.f : -1.f;
	const FRotator ToEnemy = (Attacker->GetEyeLocation() - C->GetEyeLocation()).Rotation();
	// The wall faces the first click's horizontal direction and its corners are the two WallDrawDistance (150 cm) markers,
	// so: first marker up and slightly to one side (still roughly facing the attacker), then sweep the
	// view down and across to the other side for the opposite corner (~1.5 m wide, ~2 m tall at 150 cm).
	DrawFirstRot = FRotator(45.f, ToEnemy.Yaw - DrawSide * 30.f, 0.f);
	DrawSecondRot = FRotator(-40.f, DrawFirstRot.Yaw + DrawSide * 120.f, 0.f);
	DrawStage = 1;
	DrawStageStart = Now;
	C->InputStopFire();
	bBursting = false;
}

bool ABASBotController::CanSee(const ABASCharacter* Other, FVector& OutAimPoint, bool bHead) const
{
	const ABASCharacter* C = Me();
	if (!C || !Other || Other->IsDead())
	{
		return false;
	}
	const FVector Eye = C->GetEyeLocation();
	const FVector Point = bHead ? Other->GetEyeLocation() + FVector(0.f, 0.f, 3.f)
		: Other->GetActorLocation() + FVector(0.f, 0.f, 20.f);
	if (FVector::Dist(Eye, Point) > UBASTuning::Get().BotSightRange)
	{
		return false;
	}
	FCollisionQueryParams Params(SCENE_QUERY_STAT(BASBotSight), false, C);
	FHitResult Hit;
	// Same channel as bullets: drawn walls block sight.
	if (GetWorld()->LineTraceSingleByChannel(Hit, Eye, Point, ECC_Weapon, Params) && Hit.GetActor() != Other)
	{
		return false;
	}
	OutAimPoint = Point;
	return true;
}

void ABASBotController::UpdateTarget(float Now)
{
	if (Now < NextTargetCheck)
	{
		return;
	}
	NextTargetCheck = Now + 0.2f;

	ABASCharacter* C = Me();
	ABASCharacter* Best = nullptr;
	float BestDist = TNumericLimits<float>::Max();
	for (TActorIterator<ABASCharacter> It(GetWorld()); It; ++It)
	{
		ABASCharacter* Other = *It;
		if (Other == C || Other->IsDead())
		{
			continue;
		}
		FVector Aim;
		if (!CanSee(Other, Aim, false) && !CanSee(Other, Aim, true))
		{
			continue;
		}
		const float Dist = FVector::DistSquared(C->GetActorLocation(), Other->GetActorLocation());
		if (Dist < BestDist)
		{
			BestDist = Dist;
			Best = Other;
		}
	}
	if (Best != Target.Get())
	{
		Target = Best;
		TargetAcquiredTime = Now;
		bAimHead = FMath::FRand() < UBASTuning::Get().BotHeadAimChance;
	}
}

void ABASBotController::TurnTowards(const FRotator& Desired, float DeltaSeconds, float Speed)
{
	const UBASTuning& T = UBASTuning::Get();
	FRotator Cur = GetControlRotation();
	Cur.Pitch = FRotator::NormalizeAxis(Cur.Pitch);
	FRotator New = FMath::RInterpConstantTo(Cur, Desired, DeltaSeconds, Speed);
	New.Pitch = FMath::Clamp(New.Pitch, -T.PitchDownLimit, T.PitchUpLimit);
	New.Roll = 0.f;
	SetControlRotation(New);
	if (APawn* P = GetPawn())
	{
		P->FaceRotation(New, DeltaSeconds);
	}
}

void ABASBotController::TickAim(float DeltaSeconds, float Now)
{
	const UBASTuning& T = UBASTuning::Get();
	ABASCharacter* C = Me();
	ABASCharacter* Tgt = Target.Get();
	FRotator Desired;
	if (Tgt)
	{
		FVector Aim;
		if (!CanSee(Tgt, Aim, bAimHead) && !CanSee(Tgt, Aim, !bAimHead))
		{
			Aim = Tgt->GetActorLocation();
		}
		if (Now >= NextAimErrorTime)
		{
			NextAimErrorTime = Now + FMath::FRandRange(0.4f, 0.8f);
			AimError = FRotator(FMath::FRandRange(-1.f, 1.f), FMath::FRandRange(-1.f, 1.f), 0.f) * T.BotAimErrorDeg;
		}
		Desired = (Aim - C->GetEyeLocation()).Rotation() + AimError;
	}
	else
	{
		const FVector ToGoal = WanderGoal - C->GetActorLocation();
		Desired = FRotator(0.f, ToGoal.Rotation().Yaw, 0.f);
	}
	TurnTowards(Desired, DeltaSeconds, T.BotTurnSpeed);
}

void ABASBotController::TickFire(float Now)
{
	const UBASTuning& T = UBASTuning::Get();
	ABASCharacter* C = Me();
	ABASCharacter* Tgt = Target.Get();

	// Count shots fired since last tick for the current burst.
	if (bBursting)
	{
		BurstShotsLeft -= FMath::Max(0, AmmoAtLastTick - C->GetAmmo());
	}
	AmmoAtLastTick = C->GetAmmo();

	FVector Aim;
	const bool bVisible = Tgt && (CanSee(Tgt, Aim, false) || CanSee(Tgt, Aim, true));
	if (!bVisible || C->IsReloading())
	{
		if (bBursting)
		{
			C->InputStopFire();
			bBursting = false;
		}
		if (!Tgt && C->GetAmmo() < T.MagazineSize / 2)
		{
			C->InputReload();
		}
		return;
	}

	const FVector AimDir = (Aim - C->GetEyeLocation()).GetSafeNormal();
	const float AngleErr = FMath::RadiansToDegrees(FMath::Acos(FMath::Clamp(FVector::DotProduct(AimDir, GetControlRotation().Vector()), -1.f, 1.f)));
	const bool bReady = Now - TargetAcquiredTime >= T.BotReactionTime && AngleErr < 6.f;

	if (bBursting)
	{
		if (BurstShotsLeft <= 0)
		{
			C->InputStopFire();
			bBursting = false;
			NextBurstTime = Now + FMath::FRandRange(T.BotBurstPauseMin, T.BotBurstPauseMax);
			bAimHead = FMath::FRand() < T.BotHeadAimChance;
		}
	}
	else if (bReady && Now >= NextBurstTime)
	{
		bBursting = true;
		BurstShotsLeft = FMath::RandRange(T.BotBurstMin, T.BotBurstMax);
		C->InputStartFire();
	}
}

void ABASBotController::TickMove(float Now)
{
	ABASCharacter* C = Me();
	ABASCharacter* Tgt = Target.Get();
	const FVector Loc = C->GetActorLocation();
	const float Yaw = GetControlRotation().Yaw;
	const FVector Fwd = FRotator(0.f, Yaw, 0.f).Vector();
	const FVector Right = FRotator(0.f, Yaw + 90.f, 0.f).Vector();

	if (Now < HideUntil)
	{
		C->InputSprint(false);
		C->InputMove(FVector2D::ZeroVector);
		return;
	}

	FVector2D Input = FVector2D::ZeroVector;
	if (Tgt)
	{
		if (Now >= NextStrafeSwitch)
		{
			NextStrafeSwitch = Now + FMath::FRandRange(0.6f, 1.5f);
			StrafeSign = FMath::RandBool() ? 1.f : -1.f;
		}
		const float Dist = FVector::Dist2D(Loc, Tgt->GetActorLocation());
		const float Forward = Dist > 2500.f ? 1.f : (Dist < 700.f ? -0.7f : 0.f);
		Input = FVector2D(StrafeSign, Forward);
		C->InputSprint(false);
	}
	else
	{
		if (FVector::Dist2D(Loc, WanderGoal) < 250.f)
		{
			WanderGoal = FVector(FMath::FRandRange(-2000.f, 2000.f), FMath::FRandRange(-2000.f, 2000.f), 0.f);
		}
		const FVector ToGoal = (WanderGoal - Loc).GetSafeNormal2D();
		Input = FVector2D(FVector::DotProduct(ToGoal, Right), FVector::DotProduct(ToGoal, Fwd));
		C->InputSprint(Input.Y > 0.7f);
	}

	// Simple obstacle check at knee height along the intended world direction.
	const FVector WorldDir = (Fwd * Input.Y + Right * Input.X).GetSafeNormal2D();
	if (!WorldDir.IsNearlyZero())
	{
		FCollisionQueryParams Params(SCENE_QUERY_STAT(BASBotMove), false, C);
		const FVector Start = Loc - FVector(0.f, 0.f, 40.f);
		FHitResult Hit;
		if (GetWorld()->LineTraceSingleByChannel(Hit, Start, Start + WorldDir * 150.f, ECC_Visibility, Params))
		{
			if (Tgt)
			{
				StrafeSign = -StrafeSign;
				NextStrafeSwitch = Now + 1.f;
			}
			else
			{
				WanderGoal = FVector(FMath::FRandRange(-2000.f, 2000.f), FMath::FRandRange(-2000.f, 2000.f), 0.f);
			}
		}
	}

	if (Tgt && Now >= NextJumpRoll)
	{
		NextJumpRoll = Now + 1.f;
		if (FMath::FRand() < 0.12f)
		{
			C->InputJump();
		}
	}
	C->InputMove(Input);
}

void ABASBotController::TickWallDraw(float DeltaSeconds, float Now)
{
	const UBASTuning& T = UBASTuning::Get();
	ABASCharacter* C = Me();
	C->InputMove(FVector2D::ZeroVector);
	C->InputSprint(false);

	if (DrawStage == 1)
	{
		TurnTowards(DrawFirstRot, DeltaSeconds, T.BotTurnSpeed * 3.f);
		const float Err = FMath::Abs(FRotator::NormalizeAxis(GetControlRotation().Yaw - DrawFirstRot.Yaw))
			+ FMath::Abs(FRotator::NormalizeAxis(GetControlRotation().Pitch) - DrawFirstRot.Pitch);
		if (Err < 2.f || Now - DrawStageStart > 0.4f)
		{
			if (C->IsReloading())
			{
				DrawStage = 0;
				return;
			}
			C->InputDrawWall(); // first click
			DrawStage = 2;
			DrawStageStart = Now;
		}
	}
	else if (DrawStage == 2)
	{
		const float Speed = 150.f / FMath::Max(0.05f, T.BotWallDrawTime);
		TurnTowards(DrawSecondRot, DeltaSeconds, Speed);
		const float Err = FMath::Abs(FRotator::NormalizeAxis(GetControlRotation().Yaw - DrawSecondRot.Yaw))
			+ FMath::Abs(FRotator::NormalizeAxis(GetControlRotation().Pitch) - DrawSecondRot.Pitch);
		if (Err < 2.f || Now - DrawStageStart > T.BotWallDrawTime + 0.4f)
		{
			if (C->IsDrawing())
			{
				C->InputDrawWall(); // second click
			}
			DrawStage = 0;
			LastWallTime = Now;
			HideUntil = Now + FMath::FRandRange(0.8f, 1.8f);
			if (C->GetAmmo() < T.MagazineSize * 2 / 3)
			{
				C->InputReload();
			}
		}
	}
}

void ABASBotController::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ABASCharacter* C = Me();
	if (!C)
	{
		return;
	}
	if (C->IsDead())
	{
		if (DrawStage != 0 || bBursting)
		{
			ResetState();
		}
		return;
	}
	const float Now = GetWorld()->GetTimeSeconds();

	if (DrawStage != 0)
	{
		if (!C->IsDrawing() && DrawStage == 2)
		{
			DrawStage = 0; // cancelled (e.g. we died or fired)
		}
		else
		{
			TickWallDraw(DeltaSeconds, Now);
			return;
		}
	}

	UpdateTarget(Now);
	TickAim(DeltaSeconds, Now);
	TickFire(Now);
	TickMove(Now);
}
