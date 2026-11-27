#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BASGameMode.generated.h"

class ABASArena;
class ABASCharacter;

/**
 * Prototype FFA: 1 human + bots, infinite respawns, kills/deaths tracked, no win condition yet.
 * Command-line switches:  -BASTest  (run automated rule checks, log results, quit)
 *                         -BASShots (take scripted screenshots, quit)
 *                         -BASNoBots
 */
UCLASS()
class BUILDANDSHOOT_API ABASGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ABASGameMode();

	virtual void StartPlay() override;
	virtual void RestartPlayer(AController* NewPlayer) override;

	void OnCharacterKilled(ABASCharacter* Victim, ABASCharacter* Killer, bool bHeadshot);

	ABASArena* EnsureArena();

private:
	void SpawnBots(int32 Count);
	void Respawn(TWeakObjectPtr<AController> Controller);

	UPROPERTY() TObjectPtr<ABASArena> Arena;
};
