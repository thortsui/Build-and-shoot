#include "BASArena.h"
#include "BASAssets.h"
#include "BASCharacter.h"
#include "BuildAndShoot.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PostProcessComponent.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

ABASArena::ABASArena()
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.TickGroup = TG_PrePhysics;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
}

const TCHAR* ABASArena::ThemeName(EBASMapTheme InTheme)
{
	switch (InTheme)
	{
	case EBASMapTheme::Candy:   return TEXT("Candy");
	case EBASMapTheme::Toy:     return TEXT("Toy");
	case EBASMapTheme::Ice:     return TEXT("Ice");
	case EBASMapTheme::Beach:   return TEXT("Beach");
	case EBASMapTheme::Factory: return TEXT("Factory");
	default:                    return TEXT("?");
	}
}

FTransform ABASArena::GetSpawnTransform(int32 Index)
{
	const float Angle = FMath::DegreesToRadians(45.f * Index + 22.5f);
	const float Radius = 2100.f;
	const FVector Loc(FMath::Cos(Angle) * Radius, FMath::Sin(Angle) * Radius, 100.f);
	const FRotator Rot(0.f, (-Loc).Rotation().Yaw, 0.f);
	return FTransform(Rot, Loc);
}

FTransform ABASArena::PickSpawn() const
{
	TArray<int32> Free;
	for (int32 i = 0; i < NumSpawns; ++i)
	{
		const FVector P = GetSpawnTransform(i).GetLocation();
		bool bBusy = false;
		for (TActorIterator<ABASCharacter> It(GetWorld()); It; ++It)
		{
			if (!It->IsDead() && FVector::Dist2D(It->GetActorLocation(), P) < 300.f)
			{
				bBusy = true;
				break;
			}
		}
		if (!bBusy)
		{
			Free.Add(i);
		}
	}
	const int32 Index = Free.Num() > 0 ? Free[FMath::RandHelper(Free.Num())] : FMath::RandHelper(NumSpawns);
	return GetSpawnTransform(Index);
}

UInstancedStaticMeshComponent* ABASArena::MakeISM(UStaticMesh* Mesh, UMaterialInterface* Material, bool bCollision, bool bVisible)
{
	UInstancedStaticMeshComponent* ISM = NewObject<UInstancedStaticMeshComponent>(this);
	ISM->SetupAttachment(GetRootComponent());
	ISM->SetStaticMesh(Mesh);
	if (Material)
	{
		const int32 Slots = FMath::Max(1, Mesh ? Mesh->GetStaticMaterials().Num() : 1);
		for (int32 i = 0; i < Slots; ++i)
		{
			ISM->SetMaterial(i, Material);
		}
	}
	if (bCollision)
	{
		ISM->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
	}
	else
	{
		ISM->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
	if (!bVisible)
	{
		ISM->SetHiddenInGame(true);
		ISM->SetCastShadow(false);
	}
	ISM->RegisterComponent();
	return ISM;
}

UInstancedStaticMeshComponent* ABASArena::Visual(const TCHAR* MeshName, const FLinearColor& Tint, bool bShadow)
{
	const FName Key(*FString::Printf(TEXT("%s_%s_%d"), MeshName, *Tint.ToFColor(true).ToHex(), bShadow ? 1 : 0));
	if (TObjectPtr<UInstancedStaticMeshComponent>* Found = Visuals.Find(Key))
	{
		return *Found;
	}
	UStaticMesh* Mesh = BASAssets::Prop(MeshName);
	UInstancedStaticMeshComponent* ISM = MakeISM(Mesh ? Mesh : BASAssets::Cube(), BASAssets::MakeCandy(this, Tint), false, true);
	ISM->SetCastShadow(bShadow);
	Visuals.Add(Key, ISM);
	return ISM;
}

void ABASArena::AddBox(UInstancedStaticMeshComponent* ISM, const FVector& Center, const FVector& Size, const FRotator& Rot)
{
	ISM->AddInstance(FTransform(Rot, Center, Size / 100.f));
}

void ABASArena::BlockBox(const FVector& Center, const FVector& Size, const FRotator& Rot)
{
	AddBox(Blockers, Center, Size, Rot);
}

void ABASArena::BlockCylinder(const FVector& BottomCenter, float Radius, float Height)
{
	// Engine cylinder: 100 cm diameter, 100 cm tall, pivot in the middle.
	CylBlockers->AddInstance(FTransform(FRotator::ZeroRotator, BottomCenter + FVector(0.f, 0.f, Height * 0.5f),
		FVector(Radius * 2.f, Radius * 2.f, Height) / 100.f));
}

void ABASArena::Place(UInstancedStaticMeshComponent* ISM, const FVector& Loc, const FRotator& Rot, float Scale)
{
	ISM->AddInstance(FTransform(Rot, Loc, FVector(Scale)));
}

void ABASArena::PlaceScaled(UInstancedStaticMeshComponent* ISM, const FVector& Loc, const FRotator& Rot, const FVector& Scale)
{
	ISM->AddInstance(FTransform(Rot, Loc, Scale));
}

void ABASArena::AddRamp(const TCHAR* MeshName, const FVector& Low, float YawDeg, float Length, float Height, float Width)
{
	// Mesh: rises along +X from its origin (low end) to (Length, Height).
	Place(Visual(MeshName), Low, FRotator(0.f, YawDeg, 0.f));

	// Collision: one thick slab whose top face is the slope (fills the wedge below it).
	const float SlopeDeg = FMath::RadiansToDegrees(FMath::Atan2(Height, Length));
	const float SlopeLen = FMath::Sqrt(Length * Length + Height * Height);
	const float Thick = Height + 20.f;
	const FRotator Rot(SlopeDeg, YawDeg, 0.f);
	const FVector Dir = FRotator(0.f, YawDeg, 0.f).Vector();
	const FVector Mid = Low + Dir * (Length * 0.5f) + FVector(0.f, 0.f, Height * 0.5f);
	const FVector Up = FRotationMatrix(Rot).GetUnitAxis(EAxis::Z);
	BlockBox(Mid - Up * (Thick * 0.5f), FVector(SlopeLen, Width, Thick), Rot);
}

namespace
{
	constexpr float MoverHalf = 150.f; // all travelling platforms are 3 x 3 m
}

void ABASArena::AddMover(const TCHAR* MeshName, const FVector& A, const FVector& B, float TravelTime, float WaitTime, float Phase)
{
	FMover M;
	M.A = A;
	M.B = B;
	M.TravelTime = TravelTime;
	M.WaitTime = WaitTime;
	M.Phase = Phase;

	UStaticMeshComponent* Col = NewObject<UStaticMeshComponent>(this);
	Col->SetMobility(EComponentMobility::Movable);
	Col->SetupAttachment(GetRootComponent());
	Col->SetStaticMesh(BASAssets::Cube());
	Col->SetWorldScale3D(FVector(MoverHalf * 2.f, MoverHalf * 2.f, M.Thick) / 100.f);
	Col->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
	Col->SetHiddenInGame(true);
	Col->SetCastShadow(false);
	Col->SetWorldLocation(MoverLocation(M, 0.f) - FVector(0.f, 0.f, M.Thick * 0.5f));
	Col->RegisterComponent();

	UStaticMeshComponent* Vis = NewObject<UStaticMeshComponent>(this);
	Vis->SetMobility(EComponentMobility::Movable);
	Vis->SetupAttachment(Col);
	Vis->SetAbsolute(false, false, true); // keep the prop at its own size
	Vis->SetStaticMesh(BASAssets::Prop(MeshName));
	Vis->SetMaterial(0, BASAssets::MakeCandy(this));
	Vis->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Vis->SetRelativeLocation(FVector(0.f, 0.f, 50.f)); // cube-local +50 = top surface
	Vis->SetWorldScale3D(FVector::OneVector);
	Vis->RegisterComponent();

	M.Collider = Col;
	Movers.Add(M);
}

void ABASArena::AddTurntable(const TCHAR* MeshName, const FVector& BottomCenter, float Radius, float Height, float DegPerSec)
{
	FMover M;
	M.A = M.B = BottomCenter + FVector(0.f, 0.f, Height);
	M.SpinDegPerSec = DegPerSec;
	M.Thick = Height;

	// Engine cylinder: 100 cm diameter, 100 cm tall, pivot in the middle.
	UStaticMeshComponent* Col = NewObject<UStaticMeshComponent>(this);
	Col->SetMobility(EComponentMobility::Movable);
	Col->SetupAttachment(GetRootComponent());
	Col->SetStaticMesh(BASAssets::Cylinder());
	Col->SetWorldScale3D(FVector(Radius * 2.f, Radius * 2.f, Height) / 100.f);
	Col->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
	Col->SetHiddenInGame(true);
	Col->SetCastShadow(false);
	Col->SetWorldLocation(BottomCenter + FVector(0.f, 0.f, Height * 0.5f));
	Col->RegisterComponent();

	UStaticMeshComponent* Vis = NewObject<UStaticMeshComponent>(this);
	Vis->SetMobility(EComponentMobility::Movable);
	Vis->SetupAttachment(Col);
	Vis->SetAbsolute(false, false, true);
	Vis->SetStaticMesh(BASAssets::Prop(MeshName));
	Vis->SetMaterial(0, BASAssets::MakeCandy(this));
	Vis->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Vis->SetRelativeLocation(FVector(0.f, 0.f, -50.f)); // cylinder-local -50 = bottom
	Vis->SetWorldScale3D(FVector::OneVector);
	Vis->RegisterComponent();

	M.Collider = Col;
	Movers.Add(M);
}

void ABASArena::AddSpinner(const TCHAR* MeshName, const FVector& Loc, const FRotator& Facing, float Scale, float DegPerSec)
{
	// Pivot holds the facing; the mesh spins about the pivot's Z (the mesh is modelled lying flat).
	USceneComponent* Pivot = NewObject<USceneComponent>(this);
	Pivot->SetMobility(EComponentMobility::Movable);
	Pivot->SetupAttachment(GetRootComponent());
	Pivot->SetWorldLocationAndRotation(Loc, Facing);
	Pivot->RegisterComponent();

	UStaticMeshComponent* Vis = NewObject<UStaticMeshComponent>(this);
	Vis->SetMobility(EComponentMobility::Movable);
	Vis->SetupAttachment(Pivot);
	Vis->SetStaticMesh(BASAssets::Prop(MeshName));
	Vis->SetMaterial(0, BASAssets::MakeCandy(this));
	Vis->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Vis->SetRelativeScale3D(FVector(Scale));
	Vis->RegisterComponent();
	Spinners.Add({ Vis, DegPerSec });
}

FVector ABASArena::MoverLocation(const FMover& M, float Time) const
{
	if (M.SpinDegPerSec != 0.f)
	{
		return M.A;
	}
	const float Period = 2.f * (M.TravelTime + M.WaitTime);
	float T = FMath::Fmod(Time + M.Phase, Period);
	if (T < 0.f) { T += Period; }
	auto Ease = [](float X) { return X * X * (3.f - 2.f * X); };
	if (T < M.WaitTime) { return M.A; }
	T -= M.WaitTime;
	if (T < M.TravelTime) { return FMath::Lerp(M.A, M.B, Ease(T / M.TravelTime)); }
	T -= M.TravelTime;
	if (T < M.WaitTime) { return M.B; }
	T -= M.WaitTime;
	return FMath::Lerp(M.B, M.A, Ease(T / M.TravelTime));
}

void ABASArena::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	const float Now = GetWorld()->GetTimeSeconds();
	for (FMover& M : Movers)
	{
		if (!M.Collider)
		{
			continue;
		}
		if (M.SpinDegPerSec != 0.f)
		{
			// Turntable: riders turn with it (CharacterMovement follows the base's rotation).
			M.Collider->SetWorldRotation(FRotator(0.f, FMath::Fmod(Now * M.SpinDegPerSec, 360.f), 0.f));
			continue;
		}
		const FVector Old = M.Collider->GetComponentLocation();
		const FVector New = MoverLocation(M, Now) - FVector(0.f, 0.f, M.Thick * 0.5f);
		M.Collider->SetWorldLocation(New);
		// Lets characters inherit the platform's speed when they jump off.
		M.Collider->ComponentVelocity = DeltaSeconds > 0.f ? (New - Old) / DeltaSeconds : FVector::ZeroVector;
	}
	for (FSpinner& S : Spinners)
	{
		if (S.Comp)
		{
			S.Comp->SetRelativeRotation(FRotator(0.f, FMath::Fmod(Now * S.DegPerSec, 360.f), 0.f));
		}
	}
}

void ABASArena::BuildFloor(const TCHAR* TileMesh, TFunctionRef<FLinearColor(int32, int32)> Colors, TFunctionRef<bool(int32, int32)> Skip, bool bFloorCollision)
{
	const float Tile = 500.f;
	for (int32 X = 0; X < 10; ++X)
	{
		for (int32 Y = 0; Y < 10; ++Y)
		{
			if (!Skip(X, Y))
			{
				Place(Visual(TileMesh, Colors(X, Y)), FVector(-HalfSize + Tile * (X + 0.5f), -HalfSize + Tile * (Y + 0.5f), 0.f));
			}
		}
	}
	if (bFloorCollision)
	{
		BlockBox(FVector(0.f, 0.f, -50.f), FVector(HalfSize * 2.f, HalfSize * 2.f, 100.f));
	}
}

void ABASArena::BuildFence(const TCHAR* FenceMesh)
{
	UInstancedStaticMeshComponent* Fence = Visual(FenceMesh);
	const float WallH = 400.f, WallT = 100.f, Len = HalfSize * 2.f + WallT * 2.f;
	const float Off = HalfSize + WallT * 0.5f;
	for (int32 i = 0; i < 10; ++i)
	{
		const float T = -HalfSize + 250.f + 500.f * i;
		Place(Fence, FVector(Off, T, 0.f), FRotator(0.f, 180.f, 0.f));
		Place(Fence, FVector(-Off, -T, 0.f));
		Place(Fence, FVector(-T, Off, 0.f), FRotator(0.f, -90.f, 0.f));
		Place(Fence, FVector(T, -Off, 0.f), FRotator(0.f, 90.f, 0.f));
	}
	BlockBox(FVector(Off, 0.f, WallH * 0.5f), FVector(WallT, Len, WallH));
	BlockBox(FVector(-Off, 0.f, WallH * 0.5f), FVector(WallT, Len, WallH));
	BlockBox(FVector(0.f, Off, WallH * 0.5f), FVector(Len, WallT, WallH));
	BlockBox(FVector(0.f, -Off, WallH * 0.5f), FVector(Len, WallT, WallH));
}

void ABASArena::BuildGround(const FLinearColor& Color, float Size, float TopZ)
{
	UInstancedStaticMeshComponent* Ground = MakeISM(BASAssets::Cube(), BASAssets::MakeCandy(this, Color), false, true);
	AddBox(Ground, FVector(0.f, 0.f, TopZ - 100.f), FVector(Size, Size, 200.f));
}

void ABASArena::Scatter(const TCHAR* MeshName, int32 Count, float MinDist, float MaxDist, float MinScale, float MaxScale, FRandomStream& R,
	bool bFaceCentre, float YawOffset, float Z)
{
	UInstancedStaticMeshComponent* ISM = Visual(MeshName);
	for (int32 i = 0; i < Count; ++i)
	{
		const float A = 2.f * PI * (i + R.FRandRange(-0.35f, 0.35f)) / Count + R.FRandRange(0.f, 0.3f);
		const float D = R.FRandRange(MinDist, MaxDist);
		const FVector P(FMath::Cos(A) * D, FMath::Sin(A) * D, Z);
		const float Yaw = bFaceCentre ? FMath::RadiansToDegrees(A) + YawOffset + R.FRandRange(-20.f, 20.f) : R.FRandRange(0.f, 360.f);
		Place(ISM, P, FRotator(0.f, Yaw, 0.f), R.FRandRange(MinScale, MaxScale));
	}
}

void ABASArena::BuildClouds(int32 Count, float MinDist, float MaxDist)
{
	FRandomStream R(777);
	UInstancedStaticMeshComponent* Cloud = Visual(TEXT("SM_CandyCloud"), FLinearColor::White, false);
	if (UMaterialInstanceDynamic* MID = Cast<UMaterialInstanceDynamic>(Cloud->GetMaterial(0)))
	{
		MID->SetScalarParameterValue(TEXT("SelfLit"), 0.6f);
		MID->SetScalarParameterValue(TEXT("Rim"), 0.8f);
		MID->SetScalarParameterValue(TEXT("Roughness"), 0.9f);
	}
	for (int32 i = 0; i < Count; ++i)
	{
		const float A = 2.f * PI * (i + R.FRandRange(-0.3f, 0.3f)) / Count;
		const float D = R.FRandRange(MinDist, MaxDist);
		Place(Cloud, FVector(FMath::Cos(A) * D, FMath::Sin(A) * D, R.FRandRange(2800.f, 5500.f)), FRotator(0.f, R.FRandRange(0.f, 360.f), 0.f), R.FRandRange(2.5f, 5.f));
	}
}

void ABASArena::BuildLighting(const FLook& Look)
{
	UDirectionalLightComponent* Sun = NewObject<UDirectionalLightComponent>(this);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetupAttachment(GetRootComponent());
	Sun->SetWorldRotation(Look.Sun);
	Sun->SetIntensity(Look.SunIntensity);
	Sun->SetLightColor(Look.SunColor);
	Sun->SetAtmosphereSunLight(true);
	Sun->LightSourceAngle = 2.5f; // softer shadow edges
	Sun->RegisterComponent();

	USkyAtmosphereComponent* Atmosphere = NewObject<USkyAtmosphereComponent>(this);
	Atmosphere->SetupAttachment(GetRootComponent());
	Atmosphere->SetSkyLuminanceFactor(Look.SkyLuminance);
	Atmosphere->RegisterComponent();

	USkyLightComponent* SkyLight = NewObject<USkyLightComponent>(this);
	SkyLight->SetMobility(EComponentMobility::Movable);
	SkyLight->SetupAttachment(GetRootComponent());
	SkyLight->bRealTimeCapture = true;
	SkyLight->SourceType = SLS_CapturedScene;
	SkyLight->SetIntensity(Look.SkyIntensity);
	SkyLight->RegisterComponent();
	SkyLight->RecaptureSky();

	UExponentialHeightFogComponent* Fog = NewObject<UExponentialHeightFogComponent>(this);
	Fog->SetupAttachment(GetRootComponent());
	Fog->SetFogDensity(Look.FogDensity);
	Fog->SetFogHeightFalloff(0.15f);
	Fog->SetFogInscatteringColor(Look.FogColor);
	Fog->SetStartDistance(3500.f);
	Fog->RegisterComponent();

	UPostProcessComponent* PP = NewObject<UPostProcessComponent>(this);
	PP->SetupAttachment(GetRootComponent());
	PP->bUnbound = true;
	FPostProcessSettings& S = PP->Settings;
	S.bOverride_ColorSaturation = true;
	S.ColorSaturation = FVector4(Look.Saturation, Look.Saturation, Look.Saturation, 1.f);
	S.bOverride_ColorContrast = true;
	S.ColorContrast = FVector4(0.96f, 0.96f, 0.96f, 1.f);
	S.bOverride_BloomIntensity = true;
	S.BloomIntensity = 0.55f;
	S.bOverride_AutoExposureBias = true;
	S.AutoExposureBias = Look.ExposureBias;
	S.bOverride_VignetteIntensity = true;
	S.VignetteIntensity = 0.25f;
	S.bOverride_AmbientOcclusionIntensity = true;
	S.AmbientOcclusionIntensity = 0.6f;
	PP->RegisterComponent();
}

void ABASArena::AddProbe(const TCHAR* Name, float X, float Y, float Z, bool bSlope)
{
	Probes.Add({ FString(Name), X, Y, Z, bSlope });
}

void ABASArena::AddTour(const TCHAR* Name, const FVector& Loc, const FRotator& Rot, bool bFly)
{
	Tour.Add({ FString(Name), Loc, Rot, bFly });
}

void ABASArena::BeginPlay()
{
	Super::BeginPlay();

	// Pick the map: forced with -BASMap=<name>, otherwise random each match.
	Theme = static_cast<EBASMapTheme>(FMath::RandHelper(static_cast<int32>(EBASMapTheme::Count)));
	FString Forced;
	if (FParse::Value(FCommandLine::Get(), TEXT("BASMap="), Forced))
	{
		for (int32 i = 0; i < static_cast<int32>(EBASMapTheme::Count); ++i)
		{
			if (Forced.Equals(ThemeName(static_cast<EBASMapTheme>(i)), ESearchCase::IgnoreCase))
			{
				Theme = static_cast<EBASMapTheme>(i);
			}
		}
	}
	UE_LOG(LogBAS, Display, TEXT("BASMAP %s"), ThemeName(Theme));

	Blockers = MakeISM(BASAssets::Cube(), nullptr, true, false);
	CylBlockers = MakeISM(BASAssets::Cylinder(), nullptr, true, false);

	// Shared screenshot poses (theme builders add their own after these).
	AddTour(TEXT("01_map_aerial"), FVector(-3300.f, -3300.f, 2400.f), FRotator(-30.f, 45.f, 0.f), true);
	AddTour(TEXT("01b_map_side"), FVector(0.f, -4300.f, 1200.f), FRotator(-13.f, 90.f, 0.f), true);
	AddTour(TEXT("01c_ground"), FVector(1940.f, -804.f, 100.f), FRotator(-2.f, 157.f, 0.f));
	AddProbe(TEXT("floor at ground level"), 1000.f, -300.f, 0.f);

	switch (Theme)
	{
	case EBASMapTheme::Toy:     BuildToy(); break;
	case EBASMapTheme::Ice:     BuildIce(); break;
	case EBASMapTheme::Beach:   BuildBeach(); break;
	case EBASMapTheme::Factory: BuildFactory(); break;
	default:                    BuildCandy(); break;
	}
}
