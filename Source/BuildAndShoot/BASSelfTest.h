#pragma once

#include "CoreMinimal.h"

class UWorld;

/** Automated rule checks (-BASTest) and scripted screenshots (-BASShots). */
namespace BASSelfTest
{
	void Schedule(UWorld* World);
	void ScheduleScreenshots(UWorld* World);
}
