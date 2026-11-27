#include "BASSelfTest.h"
#include "BASTouch.h"
#include "BASPlayerController.h"
#include "BuildAndShoot.h"
#include "BASCharacter.h"
#include "BASPlayerController.h"
#include "BASTuning.h"
#include "BASWall.h"
#include "BASArena.h"
#include "EngineUtils.h"
#include "Engine/World.h"
#include "Components/StaticMeshComponent.h"
#include "Components/CapsuleComponent.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/Paths.h"
#include "TimerManager.h"
#include "UnrealClient.h"

namespace
{
	int32 GPass = 0;
	int32 GFail = 0;

	void Check(bool bOk, const FString& Name, const FString& Detail = FString())
	{
		(bOk ? GPass : GFail)++;
		UE_LOG(LogBAS, Display, TEXT("BASTEST %s  %s  %s"), bOk ? TEXT("PASS") : TEXT("FAIL"), *Name, *Detail);
	}

	bool Near(float A, float B, float Tol = 1.0f) { return FMath::Abs(A - B) <= Tol; }

	/** The rule tests run on a flat, empty test pad high above the map, so the map's hills and
	 *  props never get in the way. Pad(x, y) = standing spot on the pad. */
	const FVector GPadOrigin(0.f, 0.f, 20000.f);
	FVector Pad(float X, float Y) { return GPadOrigin + FVector(X, Y, 92.f); }

	void SpawnTestPad(UWorld* World)
	{
		FActorSpawnParameters P;
		P.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		AActor* A = World->SpawnActor<AActor>(AActor::StaticClass(), FTransform(GPadOrigin), P);
		UStaticMeshComponent* Box = NewObject<UStaticMeshComponent>(A);
		A->SetRootComponent(Box);
		Box->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")));
		Box->SetCollisionProfileName(UCollisionProfile::BlockAll_ProfileName);
		Box->SetWorldLocationAndRotation(GPadOrigin - FVector(0.f, 0.f, 50.f), FRotator::ZeroRotator);
		Box->SetWorldScale3D(FVector(40.f, 40.f, 1.f));
		Box->RegisterComponent();
	}

	/** Height of the walkable surface under (X, Y), and its normal. */
	bool GroundAt(UWorld* World, float X, float Y, float& OutZ, FVector& OutNormal, float StartZ = 2000.f)
	{
		FHitResult Hit;
		FCollisionQueryParams Params(SCENE_QUERY_STAT(BASTestGround), false);
		for (TActorIterator<ABASCharacter> It(World); It; ++It) { Params.AddIgnoredActor(*It); }
		if (World->LineTraceSingleByChannel(Hit, FVector(X, Y, StartZ), FVector(X, Y, -500.f), ECC_Visibility, Params))
		{
			OutZ = Hit.ImpactPoint.Z;
			OutNormal = Hit.ImpactNormal;
			return true;
		}
		return false;
	}

	struct FMoverPose { FVector Loc; FRotator Rot; };
	TArray<FMoverPose> GMoverStart;

	/** ---- 13. Map layout (whichever map was picked) ---- */
	void RunMapTests(UWorld* World)
	{
		ABASArena* Arena = nullptr;
		for (TActorIterator<ABASArena> It(World); It; ++It) { Arena = *It; }
		Check(Arena != nullptr, TEXT("13a arena exists"));
		if (!Arena) { return; }
		const FString Map = ABASArena::ThemeName(Arena->GetTheme());
		const float WalkableZ = FMath::Cos(FMath::DegreesToRadians(44.f));
		for (const FBASMapProbe& P : Arena->GetProbes())
		{
			float Z = 0.f; FVector N;
			const bool bHit = GroundAt(World, P.X, P.Y, Z, N);
			Check(bHit && Near(Z, P.Z, 3.f) && N.Z >= WalkableZ && (!P.bSlope || N.Z < 0.995f), FString::Printf(TEXT("13b [%s] %s"), *Map, *P.Name),
				FString::Printf(TEXT("z=%.1f normalZ=%.3f"), Z, N.Z));
		}
		// Every spawn point must be free of props.
		for (int32 i = 0; i < ABASArena::NumSpawns; ++i)
		{
			const FVector L = ABASArena::GetSpawnTransform(i).GetLocation();
			FCollisionQueryParams Params(SCENE_QUERY_STAT(BASTestSpawn), false);
			for (TActorIterator<ABASCharacter> It(World); It; ++It) { Params.AddIgnoredActor(*It); }
			const bool bBlocked = World->OverlapBlockingTestByChannel(L + FVector(0.f, 0.f, 5.f), FQuat::Identity, ECC_Pawn, FCollisionShape::MakeCapsule(45.f, 92.f), Params);
			float Z = 0.f; FVector N;
			const bool bGround = GroundAt(World, L.X, L.Y, Z, N, L.Z) && Near(Z, 0.f, 3.f); // from head height: catwalks overhead are fine
			Check(!bBlocked && bGround, FString::Printf(TEXT("13c [%s] spawn %d is clear and on the floor"), *Map, i));
		}
		Check(Arena->GetNumMovers() >= 2, FString::Printf(TEXT("13d [%s] has moving platforms"), *Map), FString::Printf(TEXT("movers=%d"), Arena->GetNumMovers()));
		GMoverStart.Reset();
		for (int32 i = 0; i < Arena->GetNumMovers(); ++i)
		{
			UStaticMeshComponent* M = Arena->GetMoverCollider(i);
			GMoverStart.Add({ M ? M->GetComponentLocation() : FVector::ZeroVector, M ? M->GetComponentRotation() : FRotator::ZeroRotator });
		}
	}

	void RunMapMoveTest(UWorld* World)
	{
		for (TActorIterator<ABASArena> It(World); It; ++It)
		{
			const FString Map = ABASArena::ThemeName(It->GetTheme());
			for (int32 i = 0; i < It->GetNumMovers() && i < GMoverStart.Num(); ++i)
			{
				UStaticMeshComponent* M = It->GetMoverCollider(i);
				const float Moved = M ? FVector::Dist(M->GetComponentLocation(), GMoverStart[i].Loc) : 0.f;
				const float Turned = M ? FMath::Abs(FRotator::NormalizeAxis(M->GetComponentRotation().Yaw - GMoverStart[i].Rot.Yaw)) : 0.f;
				Check(Moved > 50.f || Turned > 10.f, FString::Printf(TEXT("13e [%s] platform %d moves"), *Map, i),
					FString::Printf(TEXT("moved %.0f cm, turned %.0f deg"), Moved, Turned));
			}
		}
	}

	int32 CountWalls(UWorld* World)
	{
		int32 N = 0;
		for (TActorIterator<ABASWall> It(World); It; ++It)
		{
			if (!It->IsActorBeingDestroyed()) { ++N; }
		}
		return N;
	}

	ABASCharacter* SpawnDummy(UWorld* World, const FVector& Loc)
	{
		FActorSpawnParameters P;
		P.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		ABASCharacter* D = World->SpawnActor<ABASCharacter>(ABASCharacter::StaticClass(), Loc, FRotator(0.f, 180.f, 0.f), P);
		if (D) { D->Test_ClearSpawnProtection(); }
		return D;
	}

	/** Two markers (WallDrawDistance): A along the first view, B along the second; rectangle in the upright plane
	 *  facing the first horizontal direction. Returns width x height. */
	FVector2D ExpectedSize(const FVector& P, const FRotator& FirstRot, const FRotator& SecondRot, float Dist)
	{
		const FRotationMatrix M(FRotator(0.f, FirstRot.Yaw, 0.f));
		const FVector R = M.GetUnitAxis(EAxis::Y);
		const FVector A = P + FirstRot.Vector() * Dist;
		const FVector B = P + SecondRot.Vector() * Dist;
		return FVector2D(FMath::Abs(FVector::DotProduct(B - A, R)), FMath::Abs(B.Z - A.Z));
	}

	/** Simulates the player turning their head while drawing (same path as mouse input). */
	void Turn(APlayerController* PC, ABASCharacter* C, const FRotator& Rot)
	{
		PC->SetControlRotation(Rot);
	}

	void Quit(UWorld* World)
	{
		if (APlayerController* PC = World->GetFirstPlayerController())
		{
			PC->ConsoleCommand(TEXT("quit"));
		}
	}

	void RunTests(UWorld* World)
	{
		const UBASTuning& T = UBASTuning::Get();
		APlayerController* PC = World->GetFirstPlayerController();
		ABASCharacter* C = PC ? Cast<ABASCharacter>(PC->GetPawn()) : nullptr;
		if (!C)
		{
			Check(false, TEXT("player pawn exists"));
			return;
		}
		C->Test_ClearSpawnProtection();
		RunMapTests(World);
		SpawnTestPad(World);
		C->SetActorLocation(Pad(-500.f, -500.f));
		PC->SetControlRotation(FRotator::ZeroRotator);
		C->FaceRotation(FRotator::ZeroRotator, 0.f);

		// ---- 1. Two markers (WallDrawDistance) form the rectangle; wall stands upright facing the first direction ----
		{
			const FVector P = C->GetEyeLocation();
			const FRotator First(30.f, 0.f, 0.f); // looking up on the first click must NOT tilt the wall
			PC->SetControlRotation(First);
			C->InputDrawWall();
			Check(C->IsDrawing(), TEXT("1a first right click starts drawing"));
			FVector F, R, U, A;
			C->GetDrawFrame(F, R, U, A);
			Check(Near(FVector::Dist(A, P), T.WallDrawDistance, 0.1f) && Near(FVector::DotProduct((A - P).GetSafeNormal(), First.Vector()), 1.f, 0.001f),
				TEXT("1b marker A is WallDrawDistance out along the centre of the view"), FString::Printf(TEXT("dist=%.2f"), FVector::Dist(A, P)));
			const FRotator Second(-50.f, 80.f, 0.f);
			Turn(PC, C, Second);
			C->InputDrawWall();
			ABASWall* Wall = C->GetWall();
			Check(Wall != nullptr && !C->IsDrawing(), TEXT("1c second right click spawns wall"));
			if (Wall)
			{
				const FVector2D Exp = ExpectedSize(P, First, Second, T.WallDrawDistance);
				const FVector Sz = Wall->GetWallSize();
				Check(Near(Sz.Y, Exp.X) && Near(Sz.Z, Exp.Y), TEXT("1d wall corners are the two markers"),
					FString::Printf(TEXT("got %.1f x %.1f, expected %.1f x %.1f"), Sz.Y, Sz.Z, Exp.X, Exp.Y));
				const FVector N = Wall->GetActorForwardVector();
				Check(Near(N.Z, 0.f, 0.001f) && Near(FMath::Abs(N.X), 1.f, 0.001f) && Near(Wall->GetActorUpVector().Z, 1.f, 0.001f),
					TEXT("1e wall stands upright and faces the first horizontal direction (no tilt)"));
				Check(Wall->Mesh->GetWalkableSlopeOverride().GetWalkableSlopeBehavior() == WalkableSlope_Unwalkable
					&& Wall->Mesh->CanCharacterStepUpOn == ECB_No, TEXT("1f wall cannot be stood on"));
				Check(Wall->Mesh->GetCollisionResponseToChannel(ECC_Weapon) == ECR_Block
					&& Wall->Mesh->GetCollisionResponseToChannel(ECC_Pawn) == ECR_Block, TEXT("1g wall blocks bullets and bodies"));
			}
		}

		// ---- 2. Movement is locked while drawing ----
		{
			PC->SetControlRotation(FRotator::ZeroRotator);
			C->InputDrawWall();
			C->GetCharacterMovement()->ConsumeInputVector();
			C->InputMove(FVector2D(0.f, 1.f));
			const FVector Pending = C->GetCharacterMovement()->GetPendingInputVector();
			Check(Pending.IsNearlyZero(), TEXT("2a movement input ignored while drawing"));
			Check(C->IsDrawing(), TEXT("2b movement keys do not cancel drawing"));
			C->InputMove(FVector2D::ZeroVector);
		}

		// ---- 3. No turn limit; too-small wall keeps the old one ----
		{
			ABASWall* OldWall = C->GetWall();
			Turn(PC, C, FRotator(0.f, 120.f, 0.f));
			Check(Near(FRotator::NormalizeAxis(PC->GetControlRotation().Yaw), 120.f, 0.1f), TEXT("3a no turn limit while drawing"),
				FString::Printf(TEXT("yaw=%.2f"), PC->GetControlRotation().Yaw));
			C->InputDrawWall(); // same height as marker A -> area 0
			Check(C->GetLastDrawResult() == EBASDrawResult::TooSmall, TEXT("3b area < 0.1 m^2 is not spawned"));
			Check(C->GetWall() == OldWall && OldWall != nullptr, TEXT("3c old wall kept when nothing spawned"));
			Check(!C->IsDrawing(), TEXT("3d player can move again"));
		}

		// ---- 4. Turning 90 deg or more still gives a finite wall ----
		{
			const FVector P = C->GetEyeLocation();
			const FRotator First(45.f, 0.f, 0.f), Second(-45.f, 90.f, 0.f);
			PC->SetControlRotation(First);
			C->InputDrawWall();
			Turn(PC, C, Second);
			C->InputDrawWall();
			const FVector2D Exp = ExpectedSize(P, First, Second, T.WallDrawDistance);
			ABASWall* Wall = C->GetWall();
			Check(Wall && Near(Wall->GetWallSize().Y, Exp.X) && Near(Wall->GetWallSize().Z, Exp.Y), TEXT("4a 90 deg turn gives the marker-to-marker wall"),
				Wall ? FString::Printf(TEXT("%.1f x %.1f (expected %.1f x %.1f)"), Wall->GetWallSize().Y, Wall->GetWallSize().Z, Exp.X, Exp.Y) : FString());
			PC->SetControlRotation(First);
			C->InputDrawWall();
			Turn(PC, C, FRotator(-45.f, 150.f, 0.f)); // looking behind you
			C->InputDrawWall();
			Wall = C->GetWall();
			const float Max = 2.f * T.WallDrawDistance;
			Check(Wall && C->GetLastDrawResult() == EBASDrawResult::Spawned && Wall->GetWallSize().Y <= Max && Wall->GetWallSize().Z <= Max,
				TEXT("4b turning past 90 deg still spawns a finite wall (each side <= 2 x marker distance)"),
				Wall ? FString::Printf(TEXT("%.1f x %.1f"), Wall->GetWallSize().Y, Wall->GetWallSize().Z) : FString());
		}

		// ---- 5. Wall stops bullets ----
		ABASCharacter* Dummy = SpawnDummy(World, Pad(500.f, -500.f));
		{
			PC->SetControlRotation(FRotator(20.f, -30.f, 0.f));
			C->InputDrawWall();
			Turn(PC, C, FRotator(-20.f, 30.f, 0.f));
			C->InputDrawWall();
			Check(CountWalls(World) == 1, TEXT("5a only one wall per player"), FString::Printf(TEXT("walls=%d"), CountWalls(World)));
			PC->SetControlRotation(FRotator::ZeroRotator);
			const FVector ToChest = (Dummy->GetActorLocation() - C->GetEyeLocation()).GetSafeNormal();
			C->Test_FireExact(ToChest);
			Check(Dummy->GetHealth() == T.MaxHealth, TEXT("5b own wall blocks own bullet"), FString::Printf(TEXT("dummy hp=%.0f"), Dummy->GetHealth()));
			Check(C->GetWall() != nullptr, TEXT("5c wall is invulnerable"));
		}

		// ---- 6. TTK: 6 body shots, 3 headshots ----
		{
			C->Test_DestroyWall();
			C->Test_SetAmmo(30);
			const FVector Chest = Dummy->GetActorLocation() + FVector(0.f, 0.f, 10.f);
			for (int32 i = 0; i < 5; ++i) { C->Test_FireExact((Chest - C->GetEyeLocation()).GetSafeNormal()); }
			Check(!Dummy->IsDead() && Near(Dummy->GetHealth(), T.MaxHealth - 5 * T.BodyDamage), TEXT("6a alive after 5 body shots"),
				FString::Printf(TEXT("hp=%.0f"), Dummy->GetHealth()));
			C->Test_FireExact((Chest - C->GetEyeLocation()).GetSafeNormal());
			Check(Dummy->IsDead(), TEXT("6b dead after 6 body shots"));

			ABASCharacter* Dummy2 = SpawnDummy(World, Pad(500.f, -300.f));
			const FVector Head = Dummy2->HeadMesh->GetComponentLocation();
			for (int32 i = 0; i < 2; ++i) { C->Test_FireExact((Head - C->GetEyeLocation()).GetSafeNormal()); }
			Check(!Dummy2->IsDead(), TEXT("6c alive after 2 headshots"), FString::Printf(TEXT("hp=%.0f"), Dummy2->GetHealth()));
			C->Test_FireExact((Head - C->GetEyeLocation()).GetSafeNormal());
			Check(Dummy2->IsDead(), TEXT("6d dead after 3 headshots"));
		}

		// ---- 7. A wall that overlaps players still spawns and pushes them out ----
		{
			// Wall plane ends up WallDrawDistance * cos(30 deg) in front of the eye; put the dummy right on it.
			const float PlaneX = -475.f + T.WallDrawDistance * FMath::Cos(FMath::DegreesToRadians(30.f));
			ABASCharacter* Dummy3 = SpawnDummy(World, Pad(PlaneX + 20.f, 340.f));
			C->SetActorLocation(Pad(-475.f, 300.f));
			PC->SetControlRotation(FRotator(30.f, 0.f, 0.f));
			C->InputDrawWall();
			Turn(PC, C, FRotator(-50.f, 70.f, 0.f));
			C->InputDrawWall();
			ABASWall* Wall = C->GetWall();
			const float Need = T.WallThickness * 0.5f + Dummy3->GetCapsuleComponent()->GetScaledCapsuleRadius();
			const float Gap = Wall ? Dummy3->GetActorLocation().X - Wall->GetActorLocation().X : 0.f;
			Check(Wall && C->GetLastDrawResult() == EBASDrawResult::Spawned && C->GetLastPushedCount() == 1 && Gap >= Need,
				TEXT("7a wall overlapping another player spawns and pushes them out"),
				FString::Printf(TEXT("pushed=%d gap=%.1f need=%.1f"), C->GetLastPushedCount(), Gap, Need));
			Dummy3->Destroy();

			// Sliding into your own wall plane between the clicks (physics keeps going while drawing):
			// the wall would cut through you, so you get pushed back.
			C->SetActorLocation(Pad(-475.f, 600.f));
			PC->SetControlRotation(FRotator(-30.f, 0.f, 0.f));
			C->InputDrawWall();
			const float SelfPlaneX = -475.f + T.WallDrawDistance * FMath::Cos(FMath::DegreesToRadians(30.f));
			C->SetActorLocation(Pad(SelfPlaneX - 10.f, 600.f));
			Turn(PC, C, FRotator(20.f, 90.f, 0.f));
			C->InputDrawWall();
			Wall = C->GetWall();
			const float SelfGap = Wall ? Wall->GetActorLocation().X - C->GetActorLocation().X : 0.f;
			const float SelfNeed = T.WallThickness * 0.5f + C->GetCapsuleComponent()->GetScaledCapsuleRadius();
			Check(Wall && C->GetLastDrawResult() == EBASDrawResult::Spawned && C->GetLastPushedCount() == 1 && SelfGap >= SelfNeed,
				TEXT("7b wall through yourself spawns and pushes you back"),
				FString::Printf(TEXT("pushed=%d gap=%.1f need=%.1f"), C->GetLastPushedCount(), SelfGap, SelfNeed));
		}

		// ---- 8. Left click while drawing: cancel + fire ----
		{
			C->SetActorLocation(Pad(-500.f, -500.f));
			PC->SetControlRotation(FRotator::ZeroRotator);
			C->InputDrawWall();
			C->InputStartFire();
			Check(!C->IsDrawing() && C->WantsFire(), TEXT("8a left click cancels drawing and starts firing"));
			C->InputStopFire();
		}

		// ---- 9. Cannot draw while reloading ----
		{
			C->Test_SetAmmo(10);
			C->InputReload();
			Check(C->IsReloading(), TEXT("9a reload started"));
			C->InputDrawWall();
			Check(!C->IsDrawing(), TEXT("9b right click ignored while reloading"));
		}

		// (10/11: death and respawn run later, after the reload above has finished.)
		UE_LOG(LogBAS, Display, TEXT("BASTEST RESULT %d passed, %d failed"), GPass, GFail);
	}

	void RunDeathTest(UWorld* World)
	{
		APlayerController* PC = World->GetFirstPlayerController();
		ABASCharacter* C = PC ? Cast<ABASCharacter>(PC->GetPawn()) : nullptr;
		if (!C)
		{
			Check(false, TEXT("10 player pawn exists for death test"));
			return;
		}
		C->Test_ClearSpawnProtection();
		PC->SetControlRotation(FRotator(10.f, 0.f, 0.f));
		C->InputDrawWall();
		Turn(PC, C, FRotator(-30.f, 40.f, 0.f));
		C->InputDrawWall();
		ABASWall* Wall = C->GetWall();
		Check(Wall != nullptr, TEXT("10a wall drawn after reload finished"));
		C->InputDrawWall(); // start another drawing, then die mid-draw
		C->ApplyHit(1000.f, false, nullptr);
		Check(C->IsDead(), TEXT("10b player died"));
		Check(!C->IsDrawing(), TEXT("10c death cancels drawing"));
		Check(Wall == nullptr || Wall->IsActorBeingDestroyed(), TEXT("10d owner's wall disappears on death"));
		UE_LOG(LogBAS, Display, TEXT("BASTEST RESULT %d passed, %d failed"), GPass, GFail);
	}

	void RunRespawnTest(UWorld* World)
	{
		APlayerController* PC = World->GetFirstPlayerController();
		ABASCharacter* C = PC ? Cast<ABASCharacter>(PC->GetPawn()) : nullptr;
		Check(C && !C->IsDead(), TEXT("11a player respawned after delay"));
		Check(C && C->GetAmmo() == UBASTuning::Get().MagazineSize, TEXT("11b respawn with a full magazine"));
		Check(C && C->IsSpawnProtected(), TEXT("11c spawn protection active"));

		// ---- 12. Phone touch controls (driven through the same code path as real touches) ----
		ABASPlayerController* BPC = Cast<ABASPlayerController>(PC);
		if (C && BPC)
		{
			using namespace BASTouch;
			using EP = FBASTouchControls::EPhase;
			const FVector2D View = BPC->GetViewSize();
			const FLayout L = MakeLayout(View);
			const FVector2D StickAt = L.StickHome;

			// Half push forward = walk, no sprint.
			BPC->HandleTouch(0, EP::Began, StickAt);
			BPC->HandleTouch(0, EP::Moved, StickAt + FVector2D(0.f, -0.5f * L.StickRadius));
			Check(Near(C->GetMoveInput().Y, 0.5f, 0.02f) && !C->IsSprintHeld(), TEXT("12a joystick half forward walks"),
				FString::Printf(TEXT("move=(%.2f, %.2f)"), C->GetMoveInput().X, C->GetMoveInput().Y));
			// Push to the outer ring = auto sprint.
			BPC->HandleTouch(0, EP::Moved, StickAt + FVector2D(0.f, -1.2f * L.StickRadius));
			Check(C->IsSprintHeld() && Near(C->GetMoveInput().Y, 1.f, 0.02f), TEXT("12b joystick pushed to the edge sprints"));
			// Sideways at the edge does not sprint (sprint is forward-only).
			BPC->HandleTouch(0, EP::Moved, StickAt + FVector2D(1.2f * L.StickRadius, 0.f));
			Check(!C->IsSprintHeld(), TEXT("12c sideways at the edge does not sprint"));
			BPC->HandleTouch(0, EP::Ended, StickAt);
			Check(C->GetMoveInput().IsNearlyZero() && !C->IsSprintHeld(), TEXT("12d releasing the joystick stops"));

			// Drag on the right half turns the view.
			const FRotator Before = PC->RotationInput;
			const FVector2D LookAt(View.X * 0.6f, View.Y * 0.3f);
			BPC->HandleTouch(1, EP::Began, LookAt);
			BPC->HandleTouch(1, EP::Moved, LookAt + FVector2D(200.f * L.Scale, -100.f * L.Scale));
			BPC->HandleTouch(1, EP::Ended, LookAt + FVector2D(200.f * L.Scale, -100.f * L.Scale));
			const float DYaw = PC->RotationInput.Yaw - Before.Yaw;
			const float DPitch = PC->RotationInput.Pitch - Before.Pitch;
			const float Sens = UBASTuning::Get().TouchLookSensitivity;
			Check(Near(DYaw, 200.f * Sens, 0.05f) && Near(DPitch, 100.f * Sens, 0.05f), TEXT("12e right-side drag turns the view (drag up = look up)"),
				FString::Printf(TEXT("yaw %.2f pitch %.2f"), DYaw, DPitch));

			// Buttons.
			auto Tap = [&](int32 Finger, EButton Id, bool bRelease)
			{
				const FVector2D P = L.Find(Id)->Center;
				BPC->HandleTouch(Finger, EP::Began, P);
				if (bRelease) { BPC->HandleTouch(Finger, EP::Ended, P); }
			};
			Tap(2, EButton::Fire, false);
			Check(C->WantsFire(), TEXT("12f holding Fire fires"));
			BPC->HandleTouch(2, EP::Ended, L.Find(EButton::Fire)->Center);
			Check(!C->WantsFire(), TEXT("12g releasing Fire stops"));

			C->Test_SetAmmo(30);
			Tap(3, EButton::Wall, true);
			Check(C->IsDrawing(), TEXT("12h Wall button starts drawing"));
			Tap(3, EButton::Wall, true);
			Check(!C->IsDrawing(), TEXT("12i second Wall tap finishes drawing"));

			Tap(4, EButton::Crouch, false);
			Check(C->IsCrouchHeld(), TEXT("12j holding Crouch crouches"));
			BPC->HandleTouch(4, EP::Ended, L.Find(EButton::Crouch)->Center);
			Check(!C->IsCrouchHeld(), TEXT("12k releasing Crouch stands"));

			Tap(5, EButton::Score, false);
			Check(BPC->IsScoreboardShown(), TEXT("12l holding Scoreboard shows it"));
			BPC->HandleTouch(5, EP::Ended, L.Find(EButton::Score)->Center);
			Check(!BPC->IsScoreboardShown(), TEXT("12m releasing Scoreboard hides it"));

			C->Test_SetAmmo(10);
			Tap(6, EButton::Reload, true);
			Check(C->IsReloading(), TEXT("12n Reload button reloads"));
		}
		RunMapMoveTest(World);
		UE_LOG(LogBAS, Display, TEXT("BASTEST FINAL %d passed, %d failed"), GPass, GFail);
	}

	FString GShotPrefix;

	void Shot(const FString& Name)
	{
		const FString Dir = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("BASShots"));
		IFileManager::Get().MakeDirectory(*Dir, true);
		const FString File = (BASTouch::IsEnabled() ? TEXT("touch_") : TEXT("")) + GShotPrefix + Name;
		FScreenshotRequest::RequestScreenshot(Dir / File + TEXT(".png"), true, false);
		UE_LOG(LogBAS, Display, TEXT("BASSHOT %s"), *(Dir / Name));
	}
}

void BASSelfTest::Schedule(UWorld* World)
{
	FTimerHandle H1, H2, H3, H4;
	World->GetTimerManager().SetTimer(H1, FTimerDelegate::CreateLambda([World]() { RunTests(World); }), 1.5f, false);
	World->GetTimerManager().SetTimer(H2, FTimerDelegate::CreateLambda([World]() { RunDeathTest(World); }), 4.0f, false);
	World->GetTimerManager().SetTimer(H3, FTimerDelegate::CreateLambda([World]() { RunRespawnTest(World); }), 6.5f, false);
	World->GetTimerManager().SetTimer(H4, FTimerDelegate::CreateLambda([World]() { Quit(World); }), 7.0f, false);
}

void BASSelfTest::ScheduleScreenshots(UWorld* World)
{
	struct FStep { float Time; TFunction<void()> Fn; };
	auto Player = [World]() -> ABASCharacter*
	{
		APlayerController* PC = World->GetFirstPlayerController();
		return PC ? Cast<ABASCharacter>(PC->GetPawn()) : nullptr;
	};
	auto PCtrl = [World]() { return World->GetFirstPlayerController(); };

	TArray<FStep> Steps;
	// Put the player somewhere and look a certain way. bFly = hover there (aerial shots).
	auto Pose = [=](const FVector& Loc, const FRotator& Rot, bool bFly)
	{
		if (ABASCharacter* C = Player())
		{
			UCharacterMovementComponent* Move = C->GetCharacterMovement();
			Move->SetMovementMode(bFly ? MOVE_Flying : MOVE_Falling);
			Move->Velocity = FVector::ZeroVector;
			C->SetActorLocation(Loc, false, nullptr, ETeleportType::TeleportPhysics);
			PCtrl()->SetControlRotation(Rot);
		}
	};
	Steps.Add({ 4.0f, [=]() {
		if (APlayerController* PC0 = PCtrl()) { PC0->ConsoleCommand(TEXT("DisableAllScreenMessages")); }
		if (ABASCharacter* C = Player()) { C->bTestGodMode = true; }
		Pose(FVector(-3300.f, -3300.f, 2400.f), FRotator(-30.f, 45.f, 0.f), true);
	} });
	// ---- Map tour: poses come from the arena (each map has its own) ----
	Steps.Add({ 4.1f, [=]() {
		for (TActorIterator<ABASArena> It(World); It; ++It) { GShotPrefix = FString(ABASArena::ThemeName(It->GetTheme())).ToLower() + TEXT("_"); }
	} });
	for (int32 i = 0; i < 6; ++i)
	{
		Steps.Add({ 6.4f + 0.9f * i, [=]() {
			for (TActorIterator<ABASArena> It(World); It; ++It)
			{
				if (It->GetTour().IsValidIndex(i)) { const FBASTourShot& T = It->GetTour()[i]; Pose(T.Loc, T.Rot, T.bFly); }
			}
		} });
		Steps.Add({ 7.0f + 0.9f * i, [=]() {
			for (TActorIterator<ABASArena> It(World); It; ++It)
			{
				if (It->GetTour().IsValidIndex(i)) { Shot(It->GetTour()[i].Name); }
			}
		} });
	}
	// ---- Draw one wall: first marker, second marker, finished wall ----
	Steps.Add({ 12.3f, [=]() {
		Pose(FVector(-700.f, -300.f, 100.f), FRotator(30.f, 60.f, 0.f), false);
		if (ABASCharacter* C = Player()) { C->InputDrawWall(); }
	} });
	Steps.Add({ 13.0f, [=]() { Shot(TEXT("02_marker1")); } });
	Steps.Add({ 13.3f, [=]() {
		if (ABASCharacter* C = Player()) { Turn(PCtrl(), C, FRotator(-45.f, 130.f, 0.f)); }
	} });
	Steps.Add({ 13.8f, [=]() { Shot(TEXT("03_marker2")); } });
	Steps.Add({ 14.0f, [=]() {
		if (ABASCharacter* C = Player()) { C->InputDrawWall(); PCtrl()->SetControlRotation(FRotator(-10.f, 60.f, 0.f)); }
	} });
	Steps.Add({ 14.4f, [=]() { Shot(TEXT("04_wall_done")); } });
	Steps.Add({ 14.6f, [=]() {
		// Step back 2.5 m to see the wall's real size in the arena.
		if (ABASCharacter* C = Player()) { const FVector Back = FRotator(0.f, 60.f, 0.f).Vector() * -250.f; C->SetActorLocation(C->GetActorLocation() + Back); PCtrl()->SetControlRotation(FRotator(-5.f, 60.f, 0.f)); }
	} });
	Steps.Add({ 14.95f, [=]() { Shot(TEXT("04b_wall_from_back")); } });
	Steps.Add({ 15.0f, [=]() { if (ABASCharacter* C = Player()) { PCtrl()->SetControlRotation(FRotator(5.f, 60.f, 0.f)); C->InputStartFire(); } } });
	Steps.Add({ 15.5f, [=]() { Shot(TEXT("05_shooting_wall")); } });
	Steps.Add({ 15.8f, [=]() { if (ABASCharacter* C = Player()) { C->InputStopFire(); } Pose(FVector(600.f, -2200.f, 100.f), FRotator(-6.f, 90.f, 0.f), false); } });
	Steps.Add({ 19.0f, [=]() {
		// Phones: show the thumbs in action (joystick pushed to the edge = sprint, Fire held).
		ABASPlayerController* BPC = Cast<ABASPlayerController>(PCtrl());
		if (BPC && BASTouch::IsEnabled())
		{
			const BASTouch::FLayout L = BASTouch::MakeLayout(BPC->GetViewSize());
			BPC->HandleTouch(0, FBASTouchControls::EPhase::Began, L.StickHome);
			BPC->HandleTouch(0, FBASTouchControls::EPhase::Moved, L.StickHome + FVector2D(0.f, -1.3f * L.StickRadius));
			BPC->HandleTouch(1, FBASTouchControls::EPhase::Began, L.Find(BASTouch::EButton::Fire)->Center);
		}
	} });
	Steps.Add({ 19.5f, [=]() { Shot(TEXT("06_bots")); } });
	Steps.Add({ 19.8f, [=]() {
		if (ABASPlayerController* BPC = Cast<ABASPlayerController>(PCtrl())) { BPC->HandleTouch(0, FBASTouchControls::EPhase::Ended, FVector2D::ZeroVector); BPC->HandleTouch(1, FBASTouchControls::EPhase::Ended, FVector2D::ZeroVector); }
	} });
	Steps.Add({ 21.5f, [=]() { if (APlayerController* PC = PCtrl()) { if (ABASPlayerController* BPC = Cast<ABASPlayerController>(PC)) { BPC->bShowScoreboard = true; } } } });
	Steps.Add({ 21.8f, [=]() { Shot(TEXT("07_scoreboard")); } });
	Steps.Add({ 22.5f, [=]() { Quit(World); } });

	// Keep whichever pawn the player currently has invincible (screenshots only).
	{
		FTimerHandle GodHandle;
		World->GetTimerManager().SetTimer(GodHandle, FTimerDelegate::CreateLambda([=]() { if (ABASCharacter* C = Player()) { C->bTestGodMode = true; } }), 0.05f, true, 0.0f);
	}

	for (const FStep& S : Steps)
	{
		FTimerHandle H;
		World->GetTimerManager().SetTimer(H, FTimerDelegate::CreateLambda(S.Fn), S.Time, false);
	}
}
