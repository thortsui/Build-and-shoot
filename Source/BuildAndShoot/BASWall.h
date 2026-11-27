#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BASWall.generated.h"

class UStaticMeshComponent;
class ABASCharacter;

/**
 * A drawn wall: an invulnerable, opaque, thin box fixed in the world.
 * Blocks bullets (Weapon channel), bodies and sight from both sides. Cannot be stood on.
 * Local space: X = wall normal (thickness), Y = width, Z = height.
 */
UCLASS()
class BUILDANDSHOOT_API ABASWall : public AActor
{
	GENERATED_BODY()

public:
	ABASWall();

	/** Size in cm: X = thickness, Y = width, Z = height. */
	void InitWall(const FVector& InSize, ABASCharacter* InOwner);

	FVector GetWallSize() const { return WallSize; }
	ABASCharacter* GetOwnerCharacter() const { return OwnerCharacter.Get(); }

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> Mesh;

protected:
	virtual void BeginPlay() override;

private:
	UFUNCTION()
	void OnRep_WallSize();
	void ApplySize();

	UPROPERTY(ReplicatedUsing = OnRep_WallSize)
	FVector WallSize = FVector(3.f, 100.f, 100.f);

	TWeakObjectPtr<ABASCharacter> OwnerCharacter;
};
