#pragma once

#include "CoreMinimal.h"

class ABASCharacter;
class APlayerController;

/**
 * On-screen touch controls for phones (Android / iOS). Shared by the PlayerController (input)
 * and the HUD (drawing), so both always agree on where each control is.
 *
 *  - Left side: floating joystick. Pushing it to the outer ring while going forward = sprint.
 *  - Right side: drag anywhere free to turn the view.
 *  - Buttons: Fire (hold; dragging on it also turns the view), Wall, Jump, Crouch (hold), Reload, Scoreboard (hold).
 */
namespace BASTouch
{
	enum class EButton : uint8 { None, Fire, Wall, Jump, Crouch, Reload, Score };

	struct FButton
	{
		EButton Id = EButton::None;
		FVector2D Center = FVector2D::ZeroVector;
		float Radius = 0.f;
		const TCHAR* Label = TEXT("");
	};

	struct FLayout
	{
		float Scale = 1.f;          // viewport height / 1080
		FVector2D StickHome;        // where the joystick sits when not touched
		float StickRadius = 0.f;
		float LeftZoneMaxX = 0.f;   // touches left of this (and not on a button) grab the joystick
		TArray<FButton> Buttons;

		const FButton* HitButton(const FVector2D& P) const;
		const FButton* Find(EButton Id) const;
	};

	FLayout MakeLayout(const FVector2D& ViewSize);

	/** True on phones/tablets, or on PC when started with -BASTouch (for testing and screenshots). */
	bool IsEnabled();
}

class FBASTouchControls
{
public:
	enum class EPhase : uint8 { Began, Moved, Ended };

	/** Feed one touch event (viewport pixels). Returns true if consumed. */
	bool HandleTouch(APlayerController* PC, ABASCharacter* C, int32 FingerId, EPhase Phase, const FVector2D& Pos, const FVector2D& ViewSize);

	/** Release everything (pawn died / changed). */
	void Reset(ABASCharacter* C);

	// ---- read by the HUD ----
	bool IsStickActive() const { return StickFinger != INDEX_NONE; }
	FVector2D GetStickCenter() const { return StickCenter; }
	FVector2D GetStickValue() const { return StickValue; }   // -1..1, +Y = forward
	bool IsStickSprinting() const { return bStickSprint; }
	bool IsButtonDown(BASTouch::EButton Id) const;

	bool bScoreboardHeld = false;

private:
	struct FFinger
	{
		enum class ERole : uint8 { Stick, Look, Button } Role = ERole::Look;
		BASTouch::EButton Button = BASTouch::EButton::None;
		FVector2D Last = FVector2D::ZeroVector;
	};

	void UpdateStick(ABASCharacter* C, const FVector2D& Pos, float Radius);
	void PressButton(ABASCharacter* C, BASTouch::EButton Id, bool bDown);

	TMap<int32, FFinger> Fingers;
	int32 StickFinger = INDEX_NONE;
	FVector2D StickCenter = FVector2D::ZeroVector;
	FVector2D StickValue = FVector2D::ZeroVector;
	bool bStickSprint = false;
};
