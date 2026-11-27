#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BASFx.generated.h"

class UStaticMeshComponent;

/** Short-lived unlit box used for tracers, impact flashes and muzzle flashes. */
UCLASS()
class BUILDANDSHOOT_API ABASFx : public AActor
{
	GENERATED_BODY()

public:
	ABASFx();

	static void SpawnTracer(UWorld* World, const FVector& Start, const FVector& End, const FLinearColor& Color);
	static void SpawnImpact(UWorld* World, const FVector& Location, const FVector& Normal, const FLinearColor& Color, float Size, float Life);

	virtual void Tick(float DeltaSeconds) override;

	UPROPERTY(VisibleAnywhere)
	TObjectPtr<UStaticMeshComponent> Mesh;

private:
	static ABASFx* SpawnBox(UWorld* World, const FTransform& Transform, const FLinearColor& Color, float Life, bool bShrinkAllAxes);

	float Life = 0.1f;
	float Age = 0.f;
	FVector BaseScale = FVector::OneVector;
	bool bShrinkAllAxes = true;
};
