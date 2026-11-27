#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerState.h"
#include "BASPlayerState.generated.h"

UCLASS()
class BUILDANDSHOOT_API ABASPlayerState : public APlayerState
{
	GENERATED_BODY()

public:
	UPROPERTY(Replicated) int32 Kills = 0;
	UPROPERTY(Replicated) int32 Deaths = 0;

	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const override;
};
