#include "BASPlayerController.h"
#include "BASCharacter.h"
#include "BASTuning.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "Camera/PlayerCameraManager.h"
#include "Kismet/KismetSystemLibrary.h"

ABASCharacter* ABASPlayerController::GetBASCharacter() const
{
	return Cast<ABASCharacter>(GetPawn());
}

FVector2D ABASPlayerController::GetViewSize() const
{
	int32 X = 0, Y = 0;
	GetViewportSize(X, Y);
	return FVector2D(FMath::Max(X, 1), FMath::Max(Y, 1));
}

bool ABASPlayerController::HandleTouch(int32 FingerId, FBASTouchControls::EPhase Phase, const FVector2D& Pos)
{
	return Touch.HandleTouch(this, GetBASCharacter(), FingerId, Phase, Pos, GetViewSize());
}

bool ABASPlayerController::InputTouch(const FTouchId TouchId, const ETouchType::Type Type, const FVector2D& TouchLocation, const float Force, const uint64 Timestamp)
{
	if (BASTouch::IsEnabled())
	{
		FBASTouchControls::EPhase Phase;
		switch (Type)
		{
		case ETouchType::Began: Phase = FBASTouchControls::EPhase::Began; break;
		case ETouchType::Moved: Phase = FBASTouchControls::EPhase::Moved; break;
		case ETouchType::Ended: Phase = FBASTouchControls::EPhase::Ended; break;
		default: return Super::InputTouch(TouchId, Type, TouchLocation, Force, Timestamp);
		}
		if (HandleTouch(static_cast<int32>(TouchId.GetIndex()), Phase, TouchLocation))
		{
			return true;
		}
	}
	return Super::InputTouch(TouchId, Type, TouchLocation, Force, Timestamp);
}

void ABASPlayerController::OnPossess(APawn* InPawn)
{
	Super::OnPossess(InPawn);
	Touch.Reset(nullptr);
}

void ABASPlayerController::OnUnPossess()
{
	Touch.Reset(GetBASCharacter());
	Super::OnUnPossess();
}

void ABASPlayerController::BeginPlay()
{
	Super::BeginPlay();
	const UBASTuning& T = UBASTuning::Get();
	if (PlayerCameraManager)
	{
		// Pitch limits: you cannot look straight down at your own feet.
		PlayerCameraManager->ViewPitchMin = -T.PitchDownLimit;
		PlayerCameraManager->ViewPitchMax = T.PitchUpLimit;
	}
	SetInputMode(FInputModeGameOnly());
	bShowMouseCursor = false;
}

void ABASPlayerController::BuildInput()
{
	if (Context)
	{
		return;
	}
	auto MakeAction = [this](const TCHAR* Name, EInputActionValueType Type)
	{
		UInputAction* A = NewObject<UInputAction>(this, Name);
		A->ValueType = Type;
		return A;
	};

	MoveAction = MakeAction(TEXT("IA_Move"), EInputActionValueType::Axis2D);
	LookAction = MakeAction(TEXT("IA_Look"), EInputActionValueType::Axis2D);
	FireAction = MakeAction(TEXT("IA_Fire"), EInputActionValueType::Boolean);
	DrawAction = MakeAction(TEXT("IA_DrawWall"), EInputActionValueType::Boolean);
	JumpAction = MakeAction(TEXT("IA_Jump"), EInputActionValueType::Boolean);
	SprintAction = MakeAction(TEXT("IA_Sprint"), EInputActionValueType::Boolean);
	CrouchAction = MakeAction(TEXT("IA_Crouch"), EInputActionValueType::Boolean);
	ReloadAction = MakeAction(TEXT("IA_Reload"), EInputActionValueType::Boolean);
	ScoreAction = MakeAction(TEXT("IA_Scoreboard"), EInputActionValueType::Boolean);
	QuitAction = MakeAction(TEXT("IA_Quit"), EInputActionValueType::Boolean);

	Context = NewObject<UInputMappingContext>(this, TEXT("IMC_Default"));

	// WASD -> 2D axis (X = right, Y = forward).
	{
		FEnhancedActionKeyMapping& W = Context->MapKey(MoveAction, EKeys::W);
		W.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(Context));
		FEnhancedActionKeyMapping& S = Context->MapKey(MoveAction, EKeys::S);
		S.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(Context));
		S.Modifiers.Add(NewObject<UInputModifierNegate>(Context));
		FEnhancedActionKeyMapping& A = Context->MapKey(MoveAction, EKeys::A);
		A.Modifiers.Add(NewObject<UInputModifierNegate>(Context));
		Context->MapKey(MoveAction, EKeys::D);
	}
	Context->MapKey(LookAction, EKeys::Mouse2D);
	Context->MapKey(FireAction, EKeys::LeftMouseButton);
	Context->MapKey(DrawAction, EKeys::RightMouseButton);
	Context->MapKey(JumpAction, EKeys::SpaceBar);
	Context->MapKey(SprintAction, EKeys::LeftShift);
	Context->MapKey(CrouchAction, EKeys::LeftControl);
	Context->MapKey(ReloadAction, EKeys::R);
	Context->MapKey(ScoreAction, EKeys::Tab);
	Context->MapKey(QuitAction, EKeys::Escape);
}

void ABASPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	BuildInput();

	if (ULocalPlayer* LP = GetLocalPlayer())
	{
		if (UEnhancedInputLocalPlayerSubsystem* Sub = LP->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>())
		{
			Sub->ClearAllMappings();
			Sub->AddMappingContext(Context, 0);
		}
	}

	UEnhancedInputComponent* EIC = Cast<UEnhancedInputComponent>(InputComponent);
	if (!EIC)
	{
		return;
	}
	EIC->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ABASPlayerController::OnMove);
	EIC->BindAction(MoveAction, ETriggerEvent::Completed, this, &ABASPlayerController::OnMoveStop);
	EIC->BindAction(LookAction, ETriggerEvent::Triggered, this, &ABASPlayerController::OnLook);
	EIC->BindAction(FireAction, ETriggerEvent::Started, this, &ABASPlayerController::OnFireStart);
	EIC->BindAction(FireAction, ETriggerEvent::Completed, this, &ABASPlayerController::OnFireStop);
	EIC->BindAction(DrawAction, ETriggerEvent::Started, this, &ABASPlayerController::OnDrawWall);
	EIC->BindAction(JumpAction, ETriggerEvent::Started, this, &ABASPlayerController::OnJump);
	EIC->BindAction(SprintAction, ETriggerEvent::Started, this, &ABASPlayerController::OnSprintStart);
	EIC->BindAction(SprintAction, ETriggerEvent::Completed, this, &ABASPlayerController::OnSprintStop);
	EIC->BindAction(CrouchAction, ETriggerEvent::Started, this, &ABASPlayerController::OnCrouchStart);
	EIC->BindAction(CrouchAction, ETriggerEvent::Completed, this, &ABASPlayerController::OnCrouchStop);
	EIC->BindAction(ReloadAction, ETriggerEvent::Started, this, &ABASPlayerController::OnReload);
	EIC->BindAction(ScoreAction, ETriggerEvent::Started, this, &ABASPlayerController::OnScoreStart);
	EIC->BindAction(ScoreAction, ETriggerEvent::Completed, this, &ABASPlayerController::OnScoreStop);
	EIC->BindAction(QuitAction, ETriggerEvent::Started, this, &ABASPlayerController::OnQuit);
}

void ABASPlayerController::UpdateRotation(float DeltaTime)
{
	// No turn limit while drawing (the wall size is bounded by the WallDrawDistance (150 cm) markers instead).
	Super::UpdateRotation(DeltaTime);
}

void ABASPlayerController::AddMessage(const FString& Text, const FLinearColor& Color)
{
	FMessage M;
	M.Text = Text;
	M.Color = Color;
	M.Time = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.f;
	Messages.Add(M);
	if (Messages.Num() > 6)
	{
		Messages.RemoveAt(0);
	}
}

void ABASPlayerController::OnMove(const FInputActionValue& Value)
{
	if (ABASCharacter* C = GetBASCharacter()) { C->InputMove(Value.Get<FVector2D>()); }
}

void ABASPlayerController::OnMoveStop(const FInputActionValue& Value)
{
	if (ABASCharacter* C = GetBASCharacter()) { C->InputMove(FVector2D::ZeroVector); }
}

void ABASPlayerController::OnLook(const FInputActionValue& Value)
{
	const FVector2D V = Value.Get<FVector2D>() * UBASTuning::Get().MouseSensitivity;
	AddYawInput(V.X);
	AddPitchInput(-V.Y);
}

void ABASPlayerController::OnFireStart() { if (ABASCharacter* C = GetBASCharacter()) { C->InputStartFire(); } }
void ABASPlayerController::OnFireStop() { if (ABASCharacter* C = GetBASCharacter()) { C->InputStopFire(); } }
void ABASPlayerController::OnDrawWall() { if (ABASCharacter* C = GetBASCharacter()) { C->InputDrawWall(); } }
void ABASPlayerController::OnJump() { if (ABASCharacter* C = GetBASCharacter()) { C->InputJump(); } }
void ABASPlayerController::OnSprintStart() { if (ABASCharacter* C = GetBASCharacter()) { C->InputSprint(true); } }
void ABASPlayerController::OnSprintStop() { if (ABASCharacter* C = GetBASCharacter()) { C->InputSprint(false); } }
void ABASPlayerController::OnCrouchStart() { if (ABASCharacter* C = GetBASCharacter()) { C->InputCrouch(true); } }
void ABASPlayerController::OnCrouchStop() { if (ABASCharacter* C = GetBASCharacter()) { C->InputCrouch(false); } }
void ABASPlayerController::OnReload() { if (ABASCharacter* C = GetBASCharacter()) { C->InputReload(); } }

void ABASPlayerController::OnQuit()
{
	UKismetSystemLibrary::QuitGame(this, this, EQuitPreference::Quit, false);
}
