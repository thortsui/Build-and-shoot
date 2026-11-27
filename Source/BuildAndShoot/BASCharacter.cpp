#include "BASCharacter.h"
#include "BuildAndShoot.h"
#include "BASTuning.h"
#include "BASAssets.h"
#include "BASWall.h"
#include "BASFx.h"
#include "BASGameMode.h"
#include "BASPlayerController.h"
#include "BASBotController.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/OverlapResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerState.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "UObject/ConstructorHelpers.h"

namespace
{
	constexpr float StandHalfHeight = 90.f;
	constexpr float CrouchHalfHeight = 55.f;
	constexpr float HeadRadius = 15.f;
}

ABASCharacter::ABASCharacter()
{
	PrimaryActorTick.bCanEverTick = true;
	AutoPossessAI = EAutoPossessAI::Disabled;

	static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));
	static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereFinder(TEXT("/Engine/BasicShapes/Sphere.Sphere"));

	UCapsuleComponent* Capsule = GetCapsuleComponent();
	Capsule->InitCapsuleSize(35.f, StandHalfHeight);
	// Bullets hit the head / body parts, never the movement capsule.
	Capsule->SetCollisionResponseToChannel(ECC_Weapon, ECR_Ignore);

	bUseControllerRotationYaw = true;
	bUseControllerRotationPitch = false;
	bUseControllerRotationRoll = false;
	BaseEyeHeight = 70.f;
	CrouchedEyeHeight = 40.f;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(Capsule);
	Camera->SetRelativeLocation(FVector(0.f, 0.f, BaseEyeHeight));
	Camera->bUsePawnControlRotation = true;

	auto MakePart = [this](const TCHAR* Name, UStaticMesh* PartMesh, USceneComponent* Parent)
	{
		UStaticMeshComponent* C = CreateDefaultSubobject<UStaticMeshComponent>(Name);
		C->SetupAttachment(Parent);
		C->SetStaticMesh(PartMesh);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetCanEverAffectNavigation(false);
		return C;
	};

	auto MakeHitZone = [](UStaticMeshComponent* C)
	{
		C->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
		C->SetCollisionObjectType(ECC_WorldDynamic);
		C->SetCollisionResponseToAllChannels(ECR_Ignore);
		C->SetCollisionResponseToChannel(ECC_Weapon, ECR_Block);
		C->SetOwnerNoSee(true);
	};

	BodyMesh = MakePart(TEXT("Body"), CubeFinder.Object, Capsule);
	MakeHitZone(BodyMesh);
	HeadMesh = MakePart(TEXT("Head"), SphereFinder.Object, Capsule);
	MakeHitZone(HeadMesh);

	GunThirdPerson = MakePart(TEXT("GunTP"), CubeFinder.Object, Capsule);
	GunThirdPerson->SetOwnerNoSee(true);

	GunFirstPerson = MakePart(TEXT("GunFP"), CubeFinder.Object, Camera);
	GunFirstPerson->SetOnlyOwnerSee(true);
	GunFirstPerson->SetCastShadow(false);
	GunFirstPerson->SetRelativeLocation(FVector(30.f, 13.f, -13.f));
	GunFirstPerson->SetRelativeScale3D(FVector(0.45f, 0.045f, 0.07f));

	PreviewMesh = MakePart(TEXT("WallPreview"), CubeFinder.Object, Capsule);
	PreviewMesh->SetUsingAbsoluteLocation(true);
	PreviewMesh->SetUsingAbsoluteRotation(true);
	PreviewMesh->SetUsingAbsoluteScale(true);
	PreviewMesh->SetOnlyOwnerSee(true);
	PreviewMesh->SetCastShadow(false);
	PreviewMesh->SetHiddenInGame(true);

	CornerMarker = MakePart(TEXT("CornerMarker"), CubeFinder.Object, Capsule);
	CornerMarker->SetUsingAbsoluteLocation(true);
	CornerMarker->SetUsingAbsoluteRotation(true);
	CornerMarker->SetUsingAbsoluteScale(true);
	CornerMarker->SetOnlyOwnerSee(true);
	CornerMarker->SetCastShadow(false);
	CornerMarker->SetHiddenInGame(true);
	CornerMarker->SetWorldScale3D(FVector(0.012f));

	UCharacterMovementComponent* CMC = GetCharacterMovement();
	CMC->GetNavAgentPropertiesRef().bCanCrouch = true;
	CMC->SetCrouchedHalfHeight(CrouchHalfHeight);
	CMC->bCanWalkOffLedgesWhenCrouching = true;

	SetBodyPose(false);
}

float ABASCharacter::Now() const
{
	const UWorld* W = GetWorld();
	return W ? W->GetTimeSeconds() : 0.f;
}

void ABASCharacter::BeginPlay()
{
	Super::BeginPlay();

	const UBASTuning& T = UBASTuning::Get();
	Health = T.MaxHealth;
	Ammo = T.MagazineSize;
	SpawnProtectionEnd = Now() + T.SpawnProtectionTime;

	UCharacterMovementComponent* CMC = GetCharacterMovement();
	CMC->MaxWalkSpeed = T.WalkSpeed;
	CMC->MaxWalkSpeedCrouched = T.CrouchSpeed;
	CMC->AirControl = T.AirControl;
	CMC->JumpZVelocity = FMath::Sqrt(2.f * FMath::Abs(CMC->GetGravityZ()) * T.JumpHeight);
	DefaultGroundFriction = CMC->GroundFriction;
	DefaultBrakingDecel = CMC->BrakingDecelerationWalking;

	Camera->SetFieldOfView(T.FieldOfView);
	CurrentEyeZ = BaseEyeHeight;

	BodyMID = BASAssets::MakeSolid(this, BASAssets::Colors::Body);
	BodyMesh->SetMaterial(0, BodyMID);
	HeadMesh->SetMaterial(0, BASAssets::MakeSolid(this, BASAssets::Colors::Head));
	UMaterialInstanceDynamic* GunMID = BASAssets::MakeSolid(this, BASAssets::Colors::Gun);
	GunThirdPerson->SetMaterial(0, GunMID);
	GunFirstPerson->SetMaterial(0, GunMID);
	PreviewMIDValid = BASAssets::MakePreview(this, BASAssets::Colors::Wall, 0.35f);
	PreviewMIDInvalid = BASAssets::MakePreview(this, FLinearColor(1.f, 0.15f, 0.1f), 0.35f);
	PreviewMesh->SetMaterial(0, PreviewMIDValid);
	CornerMarker->SetMaterial(0, BASAssets::MakeUnlit(this, FLinearColor(1.f, 1.f, 1.f)));
}

void ABASCharacter::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	if (ABASWall* Wall = CurrentWall.Get())
	{
		Wall->Destroy();
	}
	Super::EndPlay(EndPlayReason);
}

void ABASCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	const float T = Now();

	// Smooth the camera when crouching / standing.
	CurrentEyeZ = FMath::FInterpTo(CurrentEyeZ, BaseEyeHeight, DeltaSeconds, 14.f);
	Camera->SetRelativeLocation(FVector(0.f, 0.f, CurrentEyeZ));

	if (bDead)
	{
		return;
	}

	UpdateMovementState(T);
	TickWeapon(T);
	UpdateRecoilAndBloom(DeltaSeconds, T);

	if (bDrawing)
	{
		UpdatePreview();
	}

	// Spawn-protection blink.
	if (BodyMID)
	{
		const bool bProtected = IsSpawnProtected();
		const float Pulse = bProtected ? 0.5f + 0.5f * FMath::Sin(T * 20.f) : 0.f;
		BodyMID->SetVectorParameterValue(TEXT("Color"), FMath::Lerp(BASAssets::Colors::Body, FLinearColor::White, Pulse * 0.8f));
	}
}

FVector ABASCharacter::GetEyeLocation() const
{
	return Camera->GetComponentLocation();
}

FVector ABASCharacter::GetPawnViewLocation() const
{
	return GetEyeLocation();
}

bool ABASCharacter::CanJumpInternal_Implementation() const
{
	// Allow jumping out of a crouch (we stand up first in InputJump).
	return !bDead && !bDrawing && JumpIsAllowedInternal();
}

// ============================================================================
// Input
// ============================================================================

void ABASCharacter::InputMove(const FVector2D& Axis)
{
	MoveInput = Axis;
	// While drawing or sliding, movement keys do nothing (and do not cancel drawing).
	if (bDead || bDrawing || bSliding || !Controller)
	{
		return;
	}
	const FRotator YawRot(0.f, Controller->GetControlRotation().Yaw, 0.f);
	AddMovementInput(FRotationMatrix(YawRot).GetUnitAxis(EAxis::X), Axis.Y);
	AddMovementInput(FRotationMatrix(YawRot).GetUnitAxis(EAxis::Y), Axis.X);
}

void ABASCharacter::InputStartFire()
{
	if (bDead)
	{
		return;
	}
	if (bDrawing)
	{
		// Spec decision: left click while drawing cancels the drawing AND fires immediately.
		CancelDraw();
	}
	bWantsFire = true;
}

void ABASCharacter::InputStopFire()
{
	bWantsFire = false;
}

void ABASCharacter::InputDrawWall()
{
	if (bDead)
	{
		return;
	}
	if (!bDrawing)
	{
		if (bReloading)
		{
			// Spec decision: right click is ignored while reloading.
			ShowMessage(TEXT("換彈中不能畫牆"), FLinearColor(1.f, 0.8f, 0.3f));
			return;
		}
		BeginDraw();
	}
	else
	{
		LastDrawResult = FinishDraw();
	}
}

void ABASCharacter::InputJump()
{
	if (bDead || bDrawing)
	{
		return;
	}
	if (bSliding)
	{
		EndSlide(Now());
	}
	if (bIsCrouched)
	{
		UnCrouch();
	}
	Jump();
}

void ABASCharacter::InputSprint(bool bHeld)
{
	bSprintHeld = bHeld;
}

void ABASCharacter::InputCrouch(bool bHeld)
{
	bCrouchHeld = bHeld;
	if (bHeld && !bDead && !bDrawing)
	{
		TryStartSlide(Now());
	}
}

void ABASCharacter::InputReload()
{
	// Reload is blocked while drawing (drawing and reloading are mutually exclusive).
	if (!bDrawing)
	{
		StartReload();
	}
}

// ============================================================================
// Movement
// ============================================================================

void ABASCharacter::UpdateMovementState(float T)
{
	const UBASTuning& Tune = UBASTuning::Get();
	UCharacterMovementComponent* CMC = GetCharacterMovement();

	if (bSliding)
	{
		const float Speed2D = GetVelocity().Size2D();
		if (Speed2D <= Tune.CrouchSpeed + 5.f || !CMC->IsMovingOnGround() || T - SlideStartTime > 2.f)
		{
			EndSlide(T);
		}
	}

	// Hold-to-crouch. Crouch state is frozen while drawing or sliding.
	if (!bDrawing && !bSliding)
	{
		if (bCrouchHeld && !bIsCrouched && CMC->IsMovingOnGround())
		{
			Crouch();
		}
		else if (!bCrouchHeld && bIsCrouched)
		{
			UnCrouch();
		}
	}

	// Hold-to-sprint, forward only, paused while firing.
	const bool bForward = MoveInput.Y > 0.1f;
	const bool bSprint = bSprintHeld && bForward && !bWantsFire && !bIsCrouched && !bDrawing && !bSliding;
	CMC->MaxWalkSpeed = bSprint ? Tune.SprintSpeed : Tune.WalkSpeed;
}

void ABASCharacter::TryStartSlide(float T)
{
	const UBASTuning& Tune = UBASTuning::Get();
	UCharacterMovementComponent* CMC = GetCharacterMovement();
	const FVector Vel2D(GetVelocity().X, GetVelocity().Y, 0.f);
	const bool bSprinting = bSprintHeld && MoveInput.Y > 0.1f && Vel2D.Size() > Tune.WalkSpeed + 25.f;
	if (bSliding || !bSprinting || !CMC->IsMovingOnGround() || T < SlideReadyTime)
	{
		return;
	}

	bSliding = true;
	SlideStartTime = T;
	Crouch();

	// Constant deceleration so the slide covers SlideDistance before reaching crouch speed.
	const float V0 = Tune.SlideStartSpeed;
	const float V1 = Tune.CrouchSpeed;
	const float Decel = FMath::Max(1.f, (V0 * V0 - V1 * V1) / (2.f * FMath::Max(1.f, Tune.SlideDistance)));
	CMC->GroundFriction = 0.f;
	CMC->BrakingDecelerationWalking = Decel;
	CMC->Velocity = Vel2D.GetSafeNormal() * V0 + FVector(0.f, 0.f, CMC->Velocity.Z);
}

void ABASCharacter::EndSlide(float T)
{
	if (!bSliding)
	{
		return;
	}
	bSliding = false;
	SlideReadyTime = T + UBASTuning::Get().SlideCooldown;
	UCharacterMovementComponent* CMC = GetCharacterMovement();
	CMC->GroundFriction = DefaultGroundFriction;
	CMC->BrakingDecelerationWalking = DefaultBrakingDecel;
}

void ABASCharacter::OnStartCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust)
{
	Super::OnStartCrouch(HalfHeightAdjust, ScaledHalfHeightAdjust);
	CurrentEyeZ += HalfHeightAdjust; // keep the eye continuous, then ease down
	SetBodyPose(true);
}

void ABASCharacter::OnEndCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust)
{
	Super::OnEndCrouch(HalfHeightAdjust, ScaledHalfHeightAdjust);
	CurrentEyeZ -= HalfHeightAdjust;
	SetBodyPose(false);
}

void ABASCharacter::SetBodyPose(bool bCrouchedPose)
{
	// Body box from the feet up to the neck, head sphere on top. Low-poly, clearly separated for headshots.
	const float Half = bCrouchedPose ? CrouchHalfHeight : StandHalfHeight;
	const float NeckZ = Half - 2.f * HeadRadius;
	const float BodyHeight = NeckZ + Half;
	BodyMesh->SetRelativeLocation(FVector(0.f, 0.f, (NeckZ - Half) * 0.5f));
	BodyMesh->SetRelativeScale3D(FVector(0.34f, 0.50f, BodyHeight / 100.f));
	HeadMesh->SetRelativeLocation(FVector(0.f, 0.f, Half - HeadRadius));
	HeadMesh->SetRelativeScale3D(FVector(HeadRadius * 2.f / 100.f));
	GunThirdPerson->SetRelativeLocation(FVector(35.f, 22.f, NeckZ - 30.f));
	GunThirdPerson->SetRelativeScale3D(FVector(0.6f, 0.06f, 0.09f));
}

// ============================================================================
// Weapon
// ============================================================================

bool ABASCharacter::IsSpawnProtected() const
{
	return Now() < SpawnProtectionEnd;
}

float ABASCharacter::GetReloadProgress() const
{
	if (!bReloading)
	{
		return 0.f;
	}
	const float Dur = FMath::Max(0.01f, UBASTuning::Get().ReloadTime);
	return FMath::Clamp(1.f - (ReloadEndTime - Now()) / Dur, 0.f, 1.f);
}

float ABASCharacter::GetSpreadDeg() const
{
	const UBASTuning& T = UBASTuning::Get();
	const UCharacterMovementComponent* CMC = GetCharacterMovement();
	const float Speed2D = GetVelocity().Size2D();
	float Base;
	if (bSliding || CMC->IsFalling() || Speed2D > T.WalkSpeed + 25.f)
	{
		Base = T.SpreadSprintAirSlide;
	}
	else if (Speed2D > 30.f)
	{
		Base = T.SpreadMoving;
	}
	else
	{
		Base = bIsCrouched ? T.SpreadCrouchStill : T.SpreadStill;
	}
	return Base + Bloom;
}

void ABASCharacter::StartReload()
{
	const UBASTuning& T = UBASTuning::Get();
	if (bDead || bReloading || Ammo >= T.MagazineSize)
	{
		return;
	}
	bReloading = true;
	ReloadEndTime = Now() + T.ReloadTime;
}

void ABASCharacter::TickWeapon(float T)
{
	const UBASTuning& Tune = UBASTuning::Get();

	if (bReloading && T >= ReloadEndTime)
	{
		bReloading = false;
		Ammo = Tune.MagazineSize;
	}

	if (!bWantsFire || bDrawing || bReloading)
	{
		return;
	}
	if (Ammo <= 0)
	{
		StartReload();
		return;
	}

	const float Interval = 60.f / FMath::Max(1.f, Tune.RoundsPerMinute);
	if (NextFireTime < T - Interval)
	{
		NextFireTime = T; // first shot of a new burst fires immediately
	}
	int32 Shots = 0;
	while (T >= NextFireTime && Ammo > 0 && Shots < 3)
	{
		FireShot();
		NextFireTime += Interval;
		++Shots;
	}
}

void ABASCharacter::FireShot()
{
	const FRotator Aim = Controller ? Controller->GetControlRotation() : GetActorRotation();
	const float SpreadRad = FMath::DegreesToRadians(GetSpreadDeg());
	const FVector Dir = FMath::VRandCone(Aim.Vector(), SpreadRad);
	FireInDirection(Dir, true);
}

void ABASCharacter::FireInDirection(const FVector& Direction, bool bApplyRecoil)
{
	const UBASTuning& T = UBASTuning::Get();
	UWorld* World = GetWorld();
	if (!World || Ammo <= 0)
	{
		return;
	}

	--Ammo;
	LastShotTime = Now();
	SpawnProtectionEnd = -1.f; // firing ends spawn protection

	const FVector Start = GetEyeLocation();
	const FVector End = Start + Direction.GetSafeNormal() * T.Range;
	FCollisionQueryParams Params(SCENE_QUERY_STAT(BASShot), false, this);
	FHitResult Hit;
	// The first thing along the ray stops the bullet: walls (anyone's, including our own), players or terrain.
	const bool bHit = World->LineTraceSingleByChannel(Hit, Start, End, ECC_Weapon, Params);
	const FVector ImpactPoint = bHit ? Hit.ImpactPoint : End;

	ABASFx::SpawnTracer(World, GetMuzzleLocation(), ImpactPoint, BASAssets::Colors::Tracer);
	ABASFx::SpawnImpact(World, GetMuzzleLocation(), Direction, FLinearColor(1.f, 0.9f, 0.5f), 6.f, 0.04f);

	if (bHit)
	{
		if (ABASCharacter* Victim = Cast<ABASCharacter>(Hit.GetActor()))
		{
			const bool bHead = Hit.GetComponent() == Victim->HeadMesh;
			ABASFx::SpawnImpact(World, ImpactPoint, Hit.ImpactNormal, FLinearColor(1.f, 0.1f, 0.05f), 8.f, 0.12f);
			Victim->ApplyHit(bHead ? T.HeadDamage : T.BodyDamage, bHead, this);
		}
		else if (Cast<ABASWall>(Hit.GetActor()))
		{
			// Hit effect on the wall.
			ABASFx::SpawnImpact(World, ImpactPoint, Hit.ImpactNormal, FLinearColor(0.3f, 0.9f, 1.f), 12.f, 0.2f);
		}
		else
		{
			ABASFx::SpawnImpact(World, ImpactPoint, Hit.ImpactNormal, FLinearColor(0.9f, 0.8f, 0.6f), 6.f, 0.12f);
		}
	}

	Bloom = FMath::Min(Bloom + T.SpreadBloomPerShot, T.SpreadBloomMax);

	if (bApplyRecoil && Controller)
	{
		const float Kick = T.RecoilPitchPerShot;
		const float YawKick = FMath::FRandRange(-T.RecoilYawRandom, T.RecoilYawRandom);
		FRotator R = Controller->GetControlRotation();
		R.Pitch = FMath::Clamp(FRotator::NormalizeAxis(R.Pitch) + Kick, -T.PitchDownLimit, T.PitchUpLimit);
		R.Yaw += YawKick;
		Controller->SetControlRotation(R);
		RecoilAccum += FVector2D(Kick, YawKick);
	}
}

void ABASCharacter::UpdateRecoilAndBloom(float DeltaSeconds, float T)
{
	const UBASTuning& Tune = UBASTuning::Get();
	if (T - LastShotTime > 60.f / FMath::Max(1.f, Tune.RoundsPerMinute) + 0.02f)
	{
		Bloom = FMath::Max(0.f, Bloom - Tune.SpreadBloomRecovery * DeltaSeconds);
	}

	if (bDrawing || !Controller || RecoilAccum.IsNearlyZero(0.001f))
	{
		return;
	}
	if (T - LastShotTime > Tune.RecoilRecoveryDelay)
	{
		const float Len = RecoilAccum.Size();
		const float Frac = FMath::Min(1.f, Tune.RecoilRecoverySpeed * DeltaSeconds / Len);
		const FVector2D Step = RecoilAccum * Frac;
		RecoilAccum -= Step;
		FRotator R = Controller->GetControlRotation();
		R.Pitch = FMath::Clamp(FRotator::NormalizeAxis(R.Pitch) - Step.X, -Tune.PitchDownLimit, Tune.PitchUpLimit);
		R.Yaw -= Step.Y;
		Controller->SetControlRotation(R);
	}
}

FVector ABASCharacter::GetMuzzleLocation() const
{
	if (IsLocallyControlled() && IsPlayerControlled())
	{
		return GunFirstPerson->GetComponentLocation() + GunFirstPerson->GetForwardVector() * 24.f;
	}
	return GunThirdPerson->GetComponentLocation() + GunThirdPerson->GetForwardVector() * 32.f;
}

// ============================================================================
// Damage / death
// ============================================================================

void ABASCharacter::ApplyHit(float Damage, bool bHeadshot, ABASCharacter* Attacker)
{
	if (bDead || IsSpawnProtected() || bTestGodMode)
	{
		return;
	}
	Health -= Damage;
	LastDamagedTime = Now();

	if (Attacker)
	{
		Attacker->LastHitConfirmTime = Now();
		Attacker->bLastHitConfirmHead = bHeadshot;
	}
	if (ABASBotController* Bot = Cast<ABASBotController>(GetController()))
	{
		Bot->OnDamaged(Attacker);
	}
	if (Health <= 0.f)
	{
		Die(Attacker, bHeadshot);
	}
}

void ABASCharacter::Die(ABASCharacter* Killer, bool bHeadshot)
{
	bDead = true;
	Health = 0.f;
	if (bDrawing)
	{
		CancelDraw();
	}
	bWantsFire = false;
	bReloading = false;
	EndSlide(Now());

	// The owner's wall disappears on death.
	if (ABASWall* Wall = CurrentWall.Get())
	{
		Wall->Destroy();
	}
	CurrentWall = nullptr;

	ABASFx::SpawnImpact(GetWorld(), GetActorLocation(), FVector::UpVector, BASAssets::Colors::Body, 90.f, 0.35f);
	BodyMesh->SetHiddenInGame(true);
	HeadMesh->SetHiddenInGame(true);
	GunThirdPerson->SetHiddenInGame(true);
	GunFirstPerson->SetHiddenInGame(true);
	BodyMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	HeadMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	GetCharacterMovement()->StopMovementImmediately();
	GetCharacterMovement()->DisableMovement();

	if (ABASGameMode* GM = GetWorld()->GetAuthGameMode<ABASGameMode>())
	{
		GM->OnCharacterKilled(this, Killer, bHeadshot);
	}
}

void ABASCharacter::ShowMessage(const FString& Text, const FLinearColor& Color) const
{
	if (ABASPlayerController* PC = Cast<ABASPlayerController>(GetController()))
	{
		PC->AddMessage(Text, Color);
	}
}

void ABASCharacter::Test_DestroyWall()
{
	if (ABASWall* Wall = CurrentWall.Get())
	{
		Wall->Destroy();
	}
	CurrentWall = nullptr;
}

// ============================================================================
// Wall drawing
// ============================================================================

void ABASCharacter::BeginDraw()
{
	const UBASTuning& T = UBASTuning::Get();
	FRotator Rot = Controller ? Controller->GetControlRotation() : GetActorRotation();
	Rot.Roll = 0.f;
	// The wall always stands upright and faces the horizontal direction you look at on the first click
	// (looking up or down never tilts it).
	const FRotator Flat(0.f, Rot.Yaw, 0.f);
	const FRotationMatrix M(Flat);
	DrawF = M.GetUnitAxis(EAxis::X);
	DrawR = M.GetUnitAxis(EAxis::Y);
	DrawU = FVector::UpVector;
	DrawP = GetEyeLocation();
	// Marker A: WallDrawDistance (150 cm) straight out from the centre of the view.
	DrawA = DrawP + Rot.Vector() * T.WallDrawDistance;

	bDrawing = true;
	bWantsFire = false;
	RecoilAccum = FVector2D::ZeroVector;

	CornerMarker->SetWorldLocation(DrawA);
	CornerMarker->SetWorldRotation(Flat);
	CornerMarker->SetHiddenInGame(false);
	UpdatePreview();
}

void ABASCharacter::CancelDraw()
{
	bDrawing = false;
	PreviewMesh->SetHiddenInGame(true);
	CornerMarker->SetHiddenInGame(true);
}

bool ABASCharacter::ComputeDrawRect(FVector& OutCenter, FRotator& OutRotation, FVector2D& OutSize) const
{
	if (!Controller)
	{
		return false;
	}
	// Marker B: WallDrawDistance (150 cm) straight out from the centre of the view right now. Markers A and B are opposite
	// corners of the rectangle; the rectangle lies in the upright plane through A that faces the first
	// horizontal direction (B is projected onto that plane). No turn limit is needed: B is always WallDrawDistance (150 cm)
	// from the eye, so the wall can never stretch to infinity.
	const UBASTuning& T = UBASTuning::Get();
	const FVector B = GetEyeLocation() + Controller->GetControlRotation().Vector() * T.WallDrawDistance;
	const float X = FVector::DotProduct(B - DrawA, DrawR);
	const float Y = FVector::DotProduct(B - DrawA, DrawU);
	OutSize = FVector2D(FMath::Abs(X), FMath::Abs(Y));
	OutCenter = DrawA + DrawR * (X * 0.5f) + DrawU * (Y * 0.5f);
	OutRotation = FRotationMatrix::MakeFromXZ(DrawF, DrawU).Rotator();
	return true;
}

int32 ABASCharacter::PushPlayersOutOfWall(const FVector& Center, const FRotator& Rotation, const FVector2D& Size)
{
	const UBASTuning& T = UBASTuning::Get();
	const FVector Normal = Rotation.Vector();
	const FVector Extent(T.WallThickness * 0.5f + 1.f, Size.X * 0.5f, Size.Y * 0.5f);
	TArray<FOverlapResult> Overlaps;
	GetWorld()->OverlapMultiByObjectType(Overlaps, Center, Rotation.Quaternion(),
		FCollisionObjectQueryParams(ECC_Pawn), FCollisionShape::MakeBox(Extent));

	TSet<ABASCharacter*> Pushed;
	for (const FOverlapResult& O : Overlaps)
	{
		ABASCharacter* C = Cast<ABASCharacter>(O.GetActor());
		if (!C || C->IsDead() || Pushed.Contains(C))
		{
			continue;
		}
		Pushed.Add(C);
		const FVector Loc = C->GetActorLocation();
		const float Side = FVector::DotProduct(Loc - Center, Normal);
		// The drawer is pushed back toward the side they drew from; everyone else to the side they are on.
		const float Dir = (C == this) ? -1.f : (Side >= 0.f ? 1.f : -1.f);
		const float Clear = T.WallThickness * 0.5f + C->GetCapsuleComponent()->GetScaledCapsuleRadius() + 2.f;
		FVector Target = Loc + Normal * (Dir * Clear - Side);
		FRotator Facing = C->GetActorRotation();
		GetWorld()->FindTeleportSpot(C, Target, Facing);
		C->SetActorLocation(Target, false, nullptr, ETeleportType::TeleportPhysics);
	}
	return Pushed.Num();
}

void ABASCharacter::UpdatePreview()
{
	const UBASTuning& T = UBASTuning::Get();
	FVector Center;
	FRotator Rot;
	FVector2D Size;
	if (!ComputeDrawRect(Center, Rot, Size) || Size.X < 0.5f || Size.Y < 0.5f)
	{
		PreviewMesh->SetHiddenInGame(true);
		return;
	}
	const bool bValid = Size.X * Size.Y >= T.WallMinArea;
	PreviewMesh->SetMaterial(0, bValid ? PreviewMIDValid : PreviewMIDInvalid);
	PreviewMesh->SetWorldLocationAndRotation(Center, Rot);
	PreviewMesh->SetWorldScale3D(FVector(0.5f, Size.X, Size.Y) / 100.f);
	PreviewMesh->SetHiddenInGame(false);
}

EBASDrawResult ABASCharacter::FinishDraw()
{
	const UBASTuning& T = UBASTuning::Get();
	FVector Center;
	FRotator Rot;
	FVector2D Size;
	if (!ComputeDrawRect(Center, Rot, Size))
	{
		CancelDraw();
		ShowMessage(TEXT("無效位置，未生成牆"), FLinearColor(1.f, 0.5f, 0.4f));
		return EBASDrawResult::Invalid;
	}
	if (Size.X * Size.Y < T.WallMinArea)
	{
		CancelDraw();
		ShowMessage(TEXT("牆太小，未生成"), FLinearColor(1.f, 0.5f, 0.4f));
		return EBASDrawResult::TooSmall;
	}

	// Only now does the old wall disappear (one wall per player).
	if (ABASWall* Old = CurrentWall.Get())
	{
		Old->Destroy();
	}
	FActorSpawnParameters Params;
	Params.Owner = this;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	ABASWall* Wall = GetWorld()->SpawnActor<ABASWall>(ABASWall::StaticClass(), Center, Rot, Params);
	if (Wall)
	{
		Wall->InitWall(FVector(T.WallThickness, Size.X, Size.Y), this);
	}
	CurrentWall = Wall;
	CancelDraw();
	// Anyone standing where the wall appears (including you) is pushed out of it.
	LastPushedCount = PushPlayersOutOfWall(Center, Rot, Size);
	return EBASDrawResult::Spawned;
}
