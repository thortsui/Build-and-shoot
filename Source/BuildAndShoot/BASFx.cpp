#include "BASFx.h"
#include "BASAssets.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "UObject/ConstructorHelpers.h"

ABASFx::ABASFx()
{
	PrimaryActorTick.bCanEverTick = true;
	SetCanBeDamaged(false);

	static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	Mesh->SetStaticMesh(CubeFinder.Object);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetCastShadow(false);
	Mesh->SetCanEverAffectNavigation(false);
}

ABASFx* ABASFx::SpawnBox(UWorld* World, const FTransform& Transform, const FLinearColor& Color, float InLife, bool bInShrinkAllAxes)
{
	if (!World)
	{
		return nullptr;
	}
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	ABASFx* Fx = World->SpawnActor<ABASFx>(ABASFx::StaticClass(), Transform, Params);
	if (Fx)
	{
		Fx->SetActorScale3D(Transform.GetScale3D());
		Fx->BaseScale = Transform.GetScale3D();
		Fx->Life = InLife;
		Fx->bShrinkAllAxes = bInShrinkAllAxes;
		Fx->Mesh->SetMaterial(0, BASAssets::MakeUnlit(Fx, Color));
	}
	return Fx;
}

void ABASFx::SpawnTracer(UWorld* World, const FVector& Start, const FVector& End, const FLinearColor& Color)
{
	const FVector Delta = End - Start;
	const float Len = Delta.Size();
	if (Len < 1.f)
	{
		return;
	}
	const FTransform T(Delta.Rotation(), (Start + End) * 0.5f, FVector(Len / 100.f, 0.012f, 0.012f));
	SpawnBox(World, T, Color, 0.05f, false);
}

void ABASFx::SpawnImpact(UWorld* World, const FVector& Location, const FVector& Normal, const FLinearColor& Color, float Size, float InLife)
{
	const FRotator Rot = Normal.IsNearlyZero() ? FRotator::ZeroRotator : Normal.Rotation();
	const FTransform T(Rot, Location, FVector(Size / 100.f));
	SpawnBox(World, T, Color, InLife, true);
}

void ABASFx::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	Age += DeltaSeconds;
	if (Age >= Life)
	{
		Destroy();
		return;
	}
	const float Alpha = 1.f - Age / Life;
	FVector S = BaseScale;
	if (bShrinkAllAxes)
	{
		S *= Alpha;
	}
	else
	{
		S.Y *= Alpha;
		S.Z *= Alpha;
	}
	SetActorScale3D(S);
}
