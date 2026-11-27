#include "BASTouch.h"
#include "BASCharacter.h"
#include "BASTuning.h"
#include "GameFramework/PlayerController.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"

namespace BASTouch
{
	bool IsEnabled()
	{
#if PLATFORM_ANDROID || PLATFORM_IOS
		return true;
#else
		static const bool bForced = FParse::Param(FCommandLine::Get(), TEXT("BASTouch"));
		return bForced;
#endif
	}

	FLayout MakeLayout(const FVector2D& ViewSize)
	{
		const float W = ViewSize.X, H = ViewSize.Y;
		const float U = H / 1080.f;
		FLayout L;
		L.Scale = U;
		L.StickHome = FVector2D(260.f * U, H - 280.f * U);
		L.StickRadius = 150.f * U;
		L.LeftZoneMaxX = W * 0.4f;
		auto Add = [&L](EButton Id, float X, float Y, float R, const TCHAR* Label)
		{
			FButton B; B.Id = Id; B.Center = FVector2D(X, Y); B.Radius = R; B.Label = Label;
			L.Buttons.Add(B);
		};
		Add(EButton::Fire,   W - 250.f * U, H - 340.f * U, 115.f * U, TEXT("開火"));
		Add(EButton::Wall,   W - 500.f * U, H - 250.f * U,  85.f * U, TEXT("畫牆"));
		Add(EButton::Jump,   W - 130.f * U, H - 120.f * U,  72.f * U, TEXT("跳"));
		Add(EButton::Crouch, W - 330.f * U, H - 105.f * U,  72.f * U, TEXT("蹲"));
		Add(EButton::Reload, W - 450.f * U, H - 480.f * U,  60.f * U, TEXT("換彈"));
		Add(EButton::Score,  W - 90.f * U,  90.f * U,       50.f * U, TEXT("排行"));
		return L;
	}

	const FButton* FLayout::HitButton(const FVector2D& P) const
	{
		for (const FButton& B : Buttons)
		{
			// A little slack around each button so fat fingers still hit it.
			if (FVector2D::Distance(P, B.Center) <= B.Radius * 1.15f)
			{
				return &B;
			}
		}
		return nullptr;
	}

	const FButton* FLayout::Find(EButton Id) const
	{
		return Buttons.FindByPredicate([Id](const FButton& B) { return B.Id == Id; });
	}
}

bool FBASTouchControls::IsButtonDown(BASTouch::EButton Id) const
{
	for (const TPair<int32, FFinger>& P : Fingers)
	{
		if (P.Value.Role == FFinger::ERole::Button && P.Value.Button == Id)
		{
			return true;
		}
	}
	return false;
}

bool FBASTouchControls::HandleTouch(APlayerController* PC, ABASCharacter* C, int32 FingerId, EPhase Phase, const FVector2D& Pos, const FVector2D& ViewSize)
{
	using namespace BASTouch;
	const FLayout L = MakeLayout(ViewSize);
	const UBASTuning& T = UBASTuning::Get();

	if (Phase == EPhase::Began)
	{
		FFinger F;
		F.Last = Pos;
		if (const FButton* B = L.HitButton(Pos))
		{
			F.Role = FFinger::ERole::Button;
			F.Button = B->Id;
			Fingers.Add(FingerId, F);
			PressButton(C, B->Id, true);
		}
		else if (Pos.X < L.LeftZoneMaxX && StickFinger == INDEX_NONE)
		{
			// Floating joystick: its centre is wherever the thumb lands.
			F.Role = FFinger::ERole::Stick;
			Fingers.Add(FingerId, F);
			StickFinger = FingerId;
			StickCenter = Pos;
			UpdateStick(C, Pos, L.StickRadius);
		}
		else
		{
			F.Role = FFinger::ERole::Look;
			Fingers.Add(FingerId, F);
		}
		return true;
	}

	FFinger* F = Fingers.Find(FingerId);
	if (!F)
	{
		return false;
	}

	if (Phase == EPhase::Moved)
	{
		const FVector2D Delta = Pos - F->Last;
		F->Last = Pos;
		if (F->Role == FFinger::ERole::Stick)
		{
			UpdateStick(C, Pos, L.StickRadius);
		}
		else if (F->Role == FFinger::ERole::Look || (F->Role == FFinger::ERole::Button && F->Button == EButton::Fire))
		{
			// Degrees straight into the rotation input (no legacy 2.5x input scale), normalised to a
			// 1080p screen so the feel is the same on every phone. Drag up = look up.
			if (PC && !PC->IsLookInputIgnored())
			{
				const FVector2D Deg = Delta / L.Scale * T.TouchLookSensitivity;
				PC->RotationInput.Yaw += Deg.X;
				PC->RotationInput.Pitch -= Deg.Y;
			}
		}
		return true;
	}

	// Ended
	if (F->Role == FFinger::ERole::Stick)
	{
		StickFinger = INDEX_NONE;
		StickValue = FVector2D::ZeroVector;
		bStickSprint = false;
		if (C) { C->InputMove(FVector2D::ZeroVector); C->InputSprint(false); }
	}
	else if (F->Role == FFinger::ERole::Button)
	{
		const EButton Id = F->Button;
		Fingers.Remove(FingerId);
		if (!IsButtonDown(Id)) // another finger may still hold the same button
		{
			PressButton(C, Id, false);
		}
		return true;
	}
	Fingers.Remove(FingerId);
	return true;
}

void FBASTouchControls::UpdateStick(ABASCharacter* C, const FVector2D& Pos, float Radius)
{
	const UBASTuning& T = UBASTuning::Get();
	FVector2D V = (Pos - StickCenter) / FMath::Max(Radius, 1.f);
	V.Y = -V.Y; // screen up = forward
	if (V.SizeSquared() > 1.f)
	{
		V = V.GetSafeNormal();
	}
	StickValue = V;
	// Auto-sprint: stick pushed to the outer ring, mostly forward.
	bStickSprint = V.Size() >= T.TouchSprintThreshold && V.Y > 0.7f;
	if (C)
	{
		C->InputMove(V);
		C->InputSprint(bStickSprint);
	}
}

void FBASTouchControls::PressButton(ABASCharacter* C, BASTouch::EButton Id, bool bDown)
{
	using BASTouch::EButton;
	if (Id == EButton::Score)
	{
		bScoreboardHeld = bDown;
		return;
	}
	if (!C)
	{
		return;
	}
	switch (Id)
	{
	case EButton::Fire:   if (bDown) { C->InputStartFire(); } else { C->InputStopFire(); } break;
	case EButton::Wall:   if (bDown) { C->InputDrawWall(); } break;
	case EButton::Jump:   if (bDown) { C->InputJump(); } break;
	case EButton::Crouch: C->InputCrouch(bDown); break;
	case EButton::Reload: if (bDown) { C->InputReload(); } break;
	default: break;
	}
}

void FBASTouchControls::Reset(ABASCharacter* C)
{
	Fingers.Reset();
	StickFinger = INDEX_NONE;
	StickValue = FVector2D::ZeroVector;
	bStickSprint = false;
	bScoreboardHeld = false;
	if (C)
	{
		C->InputMove(FVector2D::ZeroVector);
		C->InputSprint(false);
		C->InputStopFire();
		C->InputCrouch(false);
	}
}
