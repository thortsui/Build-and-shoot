#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "BASTouch.h"
#include "BASPlayerController.generated.h"

class UInputAction;
class UInputMappingContext;
class ABASCharacter;

UCLASS()
class BUILDANDSHOOT_API ABASPlayerController : public APlayerController
{
	GENERATED_BODY()

public:
	struct FMessage
	{
		FString Text;
		FLinearColor Color;
		float Time = 0.f;
	};

	void AddMessage(const FString& Text, const FLinearColor& Color = FLinearColor::White);
	const TArray<FMessage>& GetMessages() const { return Messages; }

	bool bShowScoreboard = false;
	FString KilledByName;
	float RespawnAtTime = 0.f;

	ABASCharacter* GetBASCharacter() const;

	/** On-screen touch controls (phones, or PC with -BASTouch). */
	const FBASTouchControls& GetTouch() const { return Touch; }
	bool IsScoreboardShown() const { return bShowScoreboard || Touch.bScoreboardHeld; }

	/** Feed a touch in viewport pixels (also used by the self-test). */
	bool HandleTouch(int32 FingerId, FBASTouchControls::EPhase Phase, const FVector2D& Pos);
	FVector2D GetViewSize() const;

protected:
	virtual void BeginPlay() override;
	virtual void SetupInputComponent() override;
	virtual void UpdateRotation(float DeltaTime) override;
	virtual bool InputTouch(const FTouchId TouchId, const ETouchType::Type Type, const FVector2D& TouchLocation, const float Force, const uint64 Timestamp) override;
	virtual void OnPossess(APawn* InPawn) override;
	virtual void OnUnPossess() override;

private:
	void BuildInput();

	void OnMove(const FInputActionValue& Value);
	void OnMoveStop(const FInputActionValue& Value);
	void OnLook(const FInputActionValue& Value);
	void OnFireStart() ;
	void OnFireStop();
	void OnDrawWall();
	void OnJump();
	void OnSprintStart();
	void OnSprintStop();
	void OnCrouchStart();
	void OnCrouchStop();
	void OnReload();
	void OnScoreStart() { bShowScoreboard = true; }
	void OnScoreStop() { bShowScoreboard = false; }
	void OnQuit();

	UPROPERTY() TObjectPtr<UInputMappingContext> Context;
	UPROPERTY() TObjectPtr<UInputAction> MoveAction;
	UPROPERTY() TObjectPtr<UInputAction> LookAction;
	UPROPERTY() TObjectPtr<UInputAction> FireAction;
	UPROPERTY() TObjectPtr<UInputAction> DrawAction;
	UPROPERTY() TObjectPtr<UInputAction> JumpAction;
	UPROPERTY() TObjectPtr<UInputAction> SprintAction;
	UPROPERTY() TObjectPtr<UInputAction> CrouchAction;
	UPROPERTY() TObjectPtr<UInputAction> ReloadAction;
	UPROPERTY() TObjectPtr<UInputAction> ScoreAction;
	UPROPERTY() TObjectPtr<UInputAction> QuitAction;

	TArray<FMessage> Messages;
	FBASTouchControls Touch;
};
