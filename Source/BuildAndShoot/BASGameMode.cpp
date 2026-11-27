#include "BASGameMode.h"
#include "BuildAndShoot.h"
#include "BASArena.h"
#include "BASBotController.h"
#include "BASCharacter.h"
#include "BASHUD.h"
#include "BASPlayerController.h"
#include "BASPlayerState.h"
#include "BASSelfTest.h"
#include "BASTuning.h"
#include "Engine/World.h"
#include "GameFramework/PlayerState.h"
#include "Misc/CommandLine.h"
#include "TimerManager.h"

ABASGameMode::ABASGameMode()
{
	DefaultPawnClass = ABASCharacter::StaticClass();
	PlayerControllerClass = ABASPlayerController::StaticClass();
	PlayerStateClass = ABASPlayerState::StaticClass();
	HUDClass = ABASHUD::StaticClass();
}

ABASArena* ABASGameMode::EnsureArena()
{
	if (!Arena)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		Arena = GetWorld()->SpawnActor<ABASArena>(ABASArena::StaticClass(), FTransform::Identity, Params);
	}
	return Arena;
}

void ABASGameMode::StartPlay()
{
	EnsureArena();
	Super::StartPlay();

	const TCHAR* Cmd = FCommandLine::Get();
	const bool bTest = FParse::Param(Cmd, TEXT("BASTest"));
	const bool bShots = FParse::Param(Cmd, TEXT("BASShots"));

	if (!bTest && !FParse::Param(Cmd, TEXT("BASNoBots")))
	{
		SpawnBots(UBASTuning::Get().BotCount);
	}
	if (bTest)
	{
		BASSelfTest::Schedule(GetWorld());
	}
	else if (bShots)
	{
		BASSelfTest::ScheduleScreenshots(GetWorld());
	}
}

void ABASGameMode::SpawnBots(int32 Count)
{
	for (int32 i = 0; i < Count; ++i)
	{
		FActorSpawnParameters Params;
		Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		ABASBotController* Bot = GetWorld()->SpawnActor<ABASBotController>(ABASBotController::StaticClass(), FTransform::Identity, Params);
		if (!Bot)
		{
			continue;
		}
		if (Bot->PlayerState)
		{
			Bot->PlayerState->SetPlayerName(FString::Printf(TEXT("Bot %d"), i + 1));
		}
		RestartPlayer(Bot);
	}
}

void ABASGameMode::RestartPlayer(AController* NewPlayer)
{
	if (!NewPlayer || NewPlayer->IsPendingKillPending())
	{
		return;
	}
	if (NewPlayer->IsPlayerController() && NewPlayer->PlayerState && NewPlayer->PlayerState->GetPlayerName() != TEXT("Player"))
	{
		NewPlayer->PlayerState->SetPlayerName(TEXT("Player"));
	}
	RestartPlayerAtTransform(NewPlayer, EnsureArena()->PickSpawn());
}

void ABASGameMode::OnCharacterKilled(ABASCharacter* Victim, ABASCharacter* Killer, bool bHeadshot)
{
	if (!Victim)
	{
		return;
	}
	AController* VictimController = Victim->GetController();
	ABASPlayerState* VictimPS = Victim->GetPlayerState<ABASPlayerState>();
	ABASPlayerState* KillerPS = Killer ? Killer->GetPlayerState<ABASPlayerState>() : nullptr;
	if (VictimPS)
	{
		VictimPS->Deaths++;
	}
	if (KillerPS && Killer != Victim)
	{
		KillerPS->Kills++;
	}

	const FString VictimName = VictimPS ? VictimPS->GetPlayerName() : TEXT("?");
	const FString KillerName = KillerPS ? KillerPS->GetPlayerName() : TEXT("?");
	UE_LOG(LogBAS, Log, TEXT("%s killed %s%s"), *KillerName, *VictimName, bHeadshot ? TEXT(" (headshot)") : TEXT(""));

	const float Delay = UBASTuning::Get().RespawnDelay;
	if (Killer)
	{
		if (ABASPlayerController* KPC = Cast<ABASPlayerController>(Killer->GetController()))
		{
			KPC->AddMessage(FString::Printf(TEXT("擊殺 %s%s"), *VictimName, bHeadshot ? TEXT("（爆頭）") : TEXT("")), FLinearColor(1.f, 0.85f, 0.3f));
		}
	}
	if (ABASPlayerController* VPC = Cast<ABASPlayerController>(VictimController))
	{
		VPC->KilledByName = KillerName;
		VPC->RespawnAtTime = GetWorld()->GetTimeSeconds() + Delay;
	}

	if (VictimController)
	{
		FTimerHandle Handle;
		FTimerDelegate Del = FTimerDelegate::CreateUObject(this, &ABASGameMode::Respawn, TWeakObjectPtr<AController>(VictimController));
		GetWorldTimerManager().SetTimer(Handle, Del, FMath::Max(0.01f, Delay), false);
	}
}

void ABASGameMode::Respawn(TWeakObjectPtr<AController> Controller)
{
	AController* C = Controller.Get();
	if (!C)
	{
		return;
	}
	APawn* Old = C->GetPawn();
	C->UnPossess();
	if (Old)
	{
		Old->Destroy();
	}
	RestartPlayer(C);
}
