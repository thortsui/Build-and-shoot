#include "BASPlayerState.h"
#include "Net/UnrealNetwork.h"

void ABASPlayerState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& OutLifetimeProps) const
{
	Super::GetLifetimeReplicatedProps(OutLifetimeProps);
	DOREPLIFETIME(ABASPlayerState, Kills);
	DOREPLIFETIME(ABASPlayerState, Deaths);
}
