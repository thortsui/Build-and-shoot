#include "BASWall.h"
#include "BASAssets.h"
#include "BASCharacter.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"

ABASWall::ABASWall()
{
	PrimaryActorTick.bCanEverTick = false;
	bReplicates = true;
	SetReplicatingMovement(false);

	static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeFinder(TEXT("/Engine/BasicShapes/Cube.Cube"));

	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	Mesh->SetStaticMesh(CubeFinder.Object);
	// Blocks everything, including the custom Weapon trace channel (its default response is Block).
	Mesh->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
	// "Cannot stand on the wall": never a walkable floor, never a step-up target.
	Mesh->SetWalkableSlopeOverride(FWalkableSlopeOverride(WalkableSlope_Unwalkable, 0.f));
	Mesh->CanCharacterStepUpOn = ECB_No;
	Mesh->SetCanEverAffectNavigation(false);
}

void ABASWall::BeginPlay()
{
	Super::BeginPlay();
	Mesh->SetMaterial(0, BASAssets::MakeSolid(this, BASAssets::Colors::Wall));
	ApplySize();
}

void ABASWall::InitWall(const FVector& InSize, ABASCharacter* InOwner)
{
	WallSize = InSize;
	OwnerCharacter = InOwner;
	ApplySize();
}

void ABASWall::OnRep_WallSize()
{
	ApplySize();
}

void ABASWall::ApplySize()
{
	// Engine cube is 100 cm per side.
	Mesh->SetRelativeScale3D(WallSize / 100.f);
}

void ABASWall::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(ABASWall, WallSize);
}
