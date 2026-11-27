#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BASCharacter.generated.h"

class UCameraComponent;
class UStaticMeshComponent;
class UMaterialInstanceDynamic;
class ABASWall;

UENUM()
enum class EBASDrawResult : uint8
{
	Spawned,
	TooSmall,
	Invalid,
	NotDrawing
};

UCLASS()
class BUILDANDSHOOT_API ABASCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	ABASCharacter();

	virtual void Tick(float DeltaSeconds) override;
	virtual void OnStartCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust) override;
	virtual void OnEndCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust) override;
	virtual FVector GetPawnViewLocation() const override;

	// ---------- Input (shared by player controller and bots) ----------
	void InputMove(const FVector2D& Axis);
	void InputStartFire();
	void InputStopFire();
	void InputDrawWall();
	void InputJump();
	void InputSprint(bool bHeld);
	void InputCrouch(bool bHeld);
	void InputReload();

	// ---------- Combat ----------
	void ApplyHit(float Damage, bool bHeadshot, ABASCharacter* Attacker);
	bool IsDead() const { return bDead; }
	float GetHealth() const { return Health; }
	int32 GetAmmo() const { return Ammo; }
	bool IsReloading() const { return bReloading; }
	float GetReloadProgress() const;
	float GetSpreadDeg() const;
	bool IsSpawnProtected() const;
	bool IsSliding() const { return bSliding; }
	bool WantsFire() const { return bWantsFire; }
	FVector2D GetMoveInput() const { return MoveInput; }
	bool IsSprintHeld() const { return bSprintHeld; }
	bool IsCrouchHeld() const { return bCrouchHeld; }
	FVector GetEyeLocation() const;

	float LastHitConfirmTime = -100.f;
	bool bLastHitConfirmHead = false;
	float LastDamagedTime = -100.f;

	// ---------- Wall drawing ----------
	bool IsDrawing() const { return bDrawing; }
	ABASWall* GetWall() const { return CurrentWall.Get(); }
	EBASDrawResult GetLastDrawResult() const { return LastDrawResult; }
	/** How many players the last spawned wall pushed out of the way. */
	int32 GetLastPushedCount() const { return LastPushedCount; }
	/** Frame (forward/right/up) locked by the first right click. */
	void GetDrawFrame(FVector& OutF, FVector& OutR, FVector& OutU, FVector& OutA) const { OutF = DrawF; OutR = DrawR; OutU = DrawU; OutA = DrawA; }

	// ---------- Test hooks (used by self test / screenshot modes only) ----------
	void Test_ClearSpawnProtection() { SpawnProtectionEnd = -1.f; }
	void Test_FireExact(const FVector& Direction) { FireInDirection(Direction, false); }
	void Test_DestroyWall();
	void Test_SetAmmo(int32 InAmmo) { Ammo = InAmmo; }
	bool bTestGodMode = false;

	UPROPERTY(VisibleAnywhere) TObjectPtr<UCameraComponent> Camera;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> BodyMesh;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> HeadMesh;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> GunThirdPerson;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> GunFirstPerson;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> PreviewMesh;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> CornerMarker;

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
	virtual bool CanJumpInternal_Implementation() const override;

private:
	// Shooting
	void TickWeapon(float Now);
	void FireShot();
	void FireInDirection(const FVector& Direction, bool bApplyRecoil);
	void StartReload();
	void UpdateRecoilAndBloom(float DeltaSeconds, float Now);
	FVector GetMuzzleLocation() const;

	// Drawing
	void BeginDraw();
	EBASDrawResult FinishDraw();
	void CancelDraw();
	bool ComputeDrawRect(FVector& OutCenter, FRotator& OutRotation, FVector2D& OutSize) const;
	int32 PushPlayersOutOfWall(const FVector& Center, const FRotator& Rotation, const FVector2D& Size);
	void UpdatePreview();

	// Movement
	void UpdateMovementState(float Now);
	void TryStartSlide(float Now);
	void EndSlide(float Now);
	void SetBodyPose(bool bCrouchedPose);

	void Die(ABASCharacter* Killer, bool bHeadshot);
	void ShowMessage(const FString& Text, const FLinearColor& Color) const;
	float Now() const;

	// State
	float Health = 100.f;
	bool bDead = false;
	float SpawnProtectionEnd = 0.f;

	int32 Ammo = 30;
	bool bWantsFire = false;
	bool bReloading = false;
	float ReloadEndTime = 0.f;
	float NextFireTime = 0.f;
	float LastShotTime = -100.f;
	float Bloom = 0.f;
	FVector2D RecoilAccum = FVector2D::ZeroVector; // X = pitch, Y = yaw

	FVector2D MoveInput = FVector2D::ZeroVector;
	bool bSprintHeld = false;
	bool bCrouchHeld = false;
	bool bSliding = false;
	float SlideStartTime = 0.f;
	float SlideReadyTime = 0.f;
	float DefaultGroundFriction = 8.f;
	float DefaultBrakingDecel = 2048.f;
	float CurrentEyeZ = 70.f;

	bool bDrawing = false;
	FVector DrawP, DrawF, DrawR, DrawU, DrawA;
	EBASDrawResult LastDrawResult = EBASDrawResult::NotDrawing;
	int32 LastPushedCount = 0;

	TWeakObjectPtr<ABASWall> CurrentWall;

	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> BodyMID;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> PreviewMIDValid;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> PreviewMIDInvalid;
};
