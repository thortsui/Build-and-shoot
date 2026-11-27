#include "BASHUD.h"
#include "BASCharacter.h"
#include "BASPlayerController.h"
#include "BASPlayerState.h"
#include "BASTuning.h"
#include "CanvasItem.h"
#include "Engine/Canvas.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"
#include "Engine/Font.h"
#include "GlobalRenderResources.h"
#include "Misc/Paths.h"
#include "BASTouch.h"

UFont* ABASHUD::GetHudFont()
{
	if (!HudFont)
	{
		HudFont = NewObject<UFont>(this, TEXT("BASHudFont"));
		HudFont->FontCacheType = EFontCacheType::Runtime;
		const FString Dir = FPaths::EngineContentDir() / TEXT("Slate/Fonts/");
		HudFont->GetMutableInternalCompositeFont().DefaultTypeface.AppendFont(TEXT("Bold"), Dir + TEXT("Roboto-Bold.ttf"), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		HudFont->GetMutableInternalCompositeFont().FallbackTypeface.Typeface.AppendFont(TEXT("Bold"), Dir + TEXT("DroidSansFallback.ttf"), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		HudFont->LegacyFontName = TEXT("Bold");
	}
	return HudFont;
}

void ABASHUD::Text(const FString& S, float X, float Y, const FLinearColor& Color, int32 Size, bool bCenter)
{
	// Roboto for Latin, DroidSansFallback for Chinese.
	const FSlateFontInfo Font(GetHudFont(), FMath::RoundToInt(Size * UIScale), TEXT("Bold"));
	FCanvasTextItem Item(FVector2D(X, Y), FText::FromString(S), Font, Color);
	Item.bCentreX = bCenter;
	Item.EnableShadow(FLinearColor(0.f, 0.f, 0.f, 0.8f));
	Canvas->DrawItem(Item);
}

void ABASHUD::Rect(float X, float Y, float W, float H, const FLinearColor& Color)
{
	FCanvasTileItem Tile(FVector2D(X, Y), FVector2D(W, H), Color);
	Tile.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Tile);
}

void ABASHUD::Disc(const FVector2D& C, float R, const FLinearColor& Color)
{
	const int32 N = 40;
	TArray<FCanvasUVTri> Tris;
	Tris.Reserve(N);
	for (int32 i = 0; i < N; ++i)
	{
		const float A0 = 2.f * PI * i / N, A1 = 2.f * PI * (i + 1) / N;
		FCanvasUVTri T;
		T.V0_Pos = C; T.V1_Pos = C + R * FVector2D(FMath::Cos(A0), FMath::Sin(A0)); T.V2_Pos = C + R * FVector2D(FMath::Cos(A1), FMath::Sin(A1));
		T.V0_Color = T.V1_Color = T.V2_Color = Color;
		Tris.Add(T);
	}
	FCanvasTriangleItem Item(Tris, GWhiteTexture);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

void ABASHUD::Ring(const FVector2D& C, float R, const FLinearColor& Color, float Thickness)
{
	const int32 N = 48;
	for (int32 i = 0; i < N; ++i)
	{
		const float A0 = 2.f * PI * i / N, A1 = 2.f * PI * (i + 1) / N;
		Line(C.X + R * FMath::Cos(A0), C.Y + R * FMath::Sin(A0), C.X + R * FMath::Cos(A1), C.Y + R * FMath::Sin(A1), Color, Thickness);
	}
}

void ABASHUD::DrawTouchControls(ABASPlayerController* PC, ABASCharacter* C)
{
	using namespace BASTouch;
	const FLayout L = MakeLayout(FVector2D(Canvas->ClipX, Canvas->ClipY));
	const FBASTouchControls& T = PC->GetTouch();

	// Joystick (floating: drawn where the thumb landed, otherwise at its home spot).
	const FVector2D Base = T.IsStickActive() ? T.GetStickCenter() : L.StickHome;
	const FVector2D V = T.GetStickValue();
	Disc(Base, L.StickRadius, FLinearColor(0.f, 0.f, 0.f, 0.25f));
	Ring(Base, L.StickRadius, FLinearColor(1.f, 1.f, 1.f, 0.45f), 2.f);
	// Outer ring marks the auto-sprint zone.
	Ring(Base, L.StickRadius * UBASTuning::Get().TouchSprintThreshold, FLinearColor(1.f, 1.f, 1.f, 0.15f), 1.f);
	const FVector2D Knob = Base + FVector2D(V.X, -V.Y) * L.StickRadius;
	Disc(Knob, L.StickRadius * 0.42f, T.IsStickSprinting() ? FLinearColor(1.f, 0.8f, 0.3f, 0.75f) : FLinearColor(1.f, 1.f, 1.f, 0.55f));
	if (T.IsStickSprinting())
	{
		Text(TEXT("衝刺"), Base.X, Base.Y - L.StickRadius - 40.f * L.Scale, FLinearColor(1.f, 0.85f, 0.4f), 20, true);
	}

	for (const FButton& B : L.Buttons)
	{
		const bool bDown = T.IsButtonDown(B.Id);
		FLinearColor Fill(0.f, 0.f, 0.f, bDown ? 0.5f : 0.3f);
		if (B.Id == EButton::Fire) { Fill = FLinearColor(0.8f, 0.15f, 0.1f, bDown ? 0.65f : 0.4f); }
		if (B.Id == EButton::Wall && C && C->IsDrawing()) { Fill = FLinearColor(0.3f, 0.6f, 1.f, 0.6f); }
		Disc(B.Center, B.Radius, Fill);
		Ring(B.Center, B.Radius, FLinearColor(1.f, 1.f, 1.f, bDown ? 0.9f : 0.5f), 2.f);
		const int32 Size = B.Radius > 100.f * L.Scale ? 30 : (B.Radius > 70.f * L.Scale ? 24 : 18);
		Text(B.Label, B.Center.X, B.Center.Y - Size * 0.65f * L.Scale, FLinearColor(1.f, 1.f, 1.f, 0.95f), Size, true);
	}
}

void ABASHUD::Line(float X1, float Y1, float X2, float Y2, const FLinearColor& Color, float Thickness)
{
	FCanvasLineItem L(FVector2D(X1, Y1), FVector2D(X2, Y2));
	L.SetColor(Color);
	L.LineThickness = Thickness;
	Canvas->DrawItem(L);
}

void ABASHUD::DrawHUD()
{
	Super::DrawHUD();
	if (!Canvas)
	{
		return;
	}
	const UBASTuning& Tune = UBASTuning::Get();
	ABASPlayerController* PC = Cast<ABASPlayerController>(PlayerOwner);
	ABASCharacter* C = PC ? PC->GetBASCharacter() : nullptr;
	const float W = Canvas->ClipX, H = Canvas->ClipY;
	const float CX = W * 0.5f, CY = H * 0.5f;
	UIScale = H / 1080.f;
	const float S = UIScale;
	const float Now = GetWorld()->GetTimeSeconds();
	const bool bTouch = BASTouch::IsEnabled();

	if (C && !C->IsDead())
	{
		// ---- Damage flash ----
		const float SinceDmg = Now - C->LastDamagedTime;
		if (SinceDmg < 0.3f)
		{
			Rect(0, 0, W, H, FLinearColor(0.8f, 0.f, 0.f, 0.25f * (1.f - SinceDmg / 0.3f)));
		}

		// ---- Crosshair (fixed at screen centre; gap shows current spread) ----
		const float HalfFov = FMath::DegreesToRadians(Tune.FieldOfView * 0.5f);
		const float SpreadPx = FMath::Tan(FMath::DegreesToRadians(C->GetSpreadDeg())) / FMath::Tan(HalfFov) * CX;
		const float Gap = 4.f * S + SpreadPx;
		const float Len = 9.f * S;
		const FLinearColor CrossCol(1.f, 1.f, 1.f, 0.9f);
		Line(CX - Gap - Len, CY, CX - Gap, CY, CrossCol);
		Line(CX + Gap, CY, CX + Gap + Len, CY, CrossCol);
		Line(CX, CY - Gap - Len, CX, CY - Gap, CrossCol);
		Line(CX, CY + Gap, CX, CY + Gap + Len, CrossCol);
		Rect(CX - 1.f, CY - 1.f, 2.f, 2.f, CrossCol);

		// ---- Hit marker ----
		if (Now - C->LastHitConfirmTime < 0.15f)
		{
			const FLinearColor HC = C->bLastHitConfirmHead ? FLinearColor(1.f, 0.2f, 0.1f) : FLinearColor::White;
			const float A = 7.f * S, B = 14.f * S;
			Line(CX - B, CY - B, CX - A, CY - A, HC, 2.5f);
			Line(CX + B, CY - B, CX + A, CY - A, HC, 2.5f);
			Line(CX - B, CY + B, CX - A, CY + A, HC, 2.5f);
			Line(CX + B, CY + B, CX + A, CY + A, HC, 2.5f);
		}

		// ---- Wall drawing state ----
		if (C->IsDrawing())
		{
			Text(bTouch ? TEXT("畫牆中　畫牆鍵：放下對角並生成　開火鍵：取消並開槍") : TEXT("畫牆中　右鍵：放下對角並生成　左鍵：取消並開槍"), CX, H - 190.f * S, FLinearColor(0.8f, 0.92f, 1.f), 20, true);
		}

		// ---- Health (bottom-left) ----
		const float HP = FMath::Max(0.f, C->GetHealth());
		// Phones: health moves to the top-left and ammo to the top-right, away from the thumbs.
		const float HPY = bTouch ? 150.f * S : H - 70.f * S;
		const float AX = bTouch ? W - 420.f * S : W - 260.f * S;
		const float AY = bTouch ? 112.f * S : H - 70.f * S;
		Rect(40.f * S, HPY, 300.f * S, 22.f * S, FLinearColor(0.f, 0.f, 0.f, 0.45f));
		Rect(40.f * S, HPY, 300.f * S * HP / Tune.MaxHealth, 22.f * S, FLinearColor(0.35f, 0.9f, 0.45f, 0.9f));
		Text(FString::Printf(TEXT("%d"), FMath::CeilToInt(HP)), 40.f * S, HPY - 42.f * S, FLinearColor::White, 30);

		// ---- Ammo (bottom-right) ----
		if (C->IsReloading())
		{
			Text(TEXT("換彈中"), AX, AY - 42.f * S, FLinearColor(1.f, 0.85f, 0.3f), 30);
			Rect(AX, AY, 220.f * S, 22.f * S, FLinearColor(0.f, 0.f, 0.f, 0.45f));
			Rect(AX, AY, 220.f * S * C->GetReloadProgress(), 22.f * S, FLinearColor(1.f, 0.85f, 0.3f, 0.9f));
		}
		else
		{
			const FLinearColor AC = C->GetAmmo() <= 5 ? FLinearColor(1.f, 0.4f, 0.3f) : FLinearColor::White;
			Text(FString::Printf(TEXT("%d / ∞"), C->GetAmmo()), AX, AY - 42.f * S, AC, 30);
			if (!bTouch)
			{
				Text(TEXT("R 換彈"), AX, H - 66.f * S, FLinearColor(0.8f, 0.8f, 0.8f), 16);
			}
		}

		if (C->IsSpawnProtected())
		{
			Text(TEXT("重生保護中（開槍解除）"), CX, H - 240.f * S, FLinearColor(0.6f, 1.f, 0.7f), 20, true);
		}
	}
	else if (PC)
	{
		// ---- Dead ----
		Rect(0, 0, W, H, FLinearColor(0.f, 0.f, 0.f, 0.35f));
		Text(FString::Printf(TEXT("被 %s 擊殺"), *PC->KilledByName), CX, CY - 60.f * S, FLinearColor(1.f, 0.4f, 0.3f), 40, true);
		const float Left = FMath::Max(0.f, PC->RespawnAtTime - Now);
		Text(FString::Printf(TEXT("%.1f 秒後重生"), Left), CX, CY, FLinearColor::White, 26, true);
	}

	// ---- K / D (top-left) ----
	if (PC)
	{
		if (const ABASPlayerState* PS = PC->GetPlayerState<ABASPlayerState>())
		{
			Text(FString::Printf(TEXT("擊殺 %d　死亡 %d"), PS->Kills, PS->Deaths), 40.f * S, 30.f * S, FLinearColor::White, 24);
			if (!bTouch)
			{
				Text(TEXT("Tab 排行榜　Esc 離開"), 40.f * S, 66.f * S, FLinearColor(0.75f, 0.75f, 0.75f), 14);
			}
		}

		// ---- Messages (top-centre) ----
		float MY = 110.f * S;
		for (const ABASPlayerController::FMessage& M : PC->GetMessages())
		{
			const float Age = Now - M.Time;
			if (Age > 3.f)
			{
				continue;
			}
			FLinearColor Col = M.Color;
			Col.A = FMath::Clamp(3.f - Age, 0.f, 1.f);
			Text(M.Text, CX, MY, Col, 22, true);
			MY += 32.f * S;
		}

		if (bTouch && C && !C->IsDead())
		{
			DrawTouchControls(PC, C);
		}

		if (PC->IsScoreboardShown())
		{
			DrawScoreboard();
		}
	}
}

void ABASHUD::DrawScoreboard()
{
	const AGameStateBase* GS = GetWorld()->GetGameState();
	if (!GS)
	{
		return;
	}
	TArray<const ABASPlayerState*> List;
	for (const APlayerState* P : GS->PlayerArray)
	{
		if (const ABASPlayerState* BP = Cast<ABASPlayerState>(P))
		{
			List.Add(BP);
		}
	}
	List.Sort([](const ABASPlayerState& A, const ABASPlayerState& B)
	{
		return A.Kills != B.Kills ? A.Kills > B.Kills : A.Deaths < B.Deaths;
	});

	const float S = UIScale;
	const float W = 520.f * S;
	const float X = Canvas->ClipX * 0.5f - W * 0.5f;
	float Y = 180.f * S;
	Rect(X, Y, W, (70.f + 40.f * List.Num()) * S, FLinearColor(0.f, 0.f, 0.f, 0.6f));
	Text(TEXT("玩家"), X + 24.f * S, Y + 16.f * S, FLinearColor(0.8f, 0.8f, 0.8f), 18);
	Text(TEXT("擊殺"), X + 320.f * S, Y + 16.f * S, FLinearColor(0.8f, 0.8f, 0.8f), 18);
	Text(TEXT("死亡"), X + 420.f * S, Y + 16.f * S, FLinearColor(0.8f, 0.8f, 0.8f), 18);
	Y += 58.f * S;
	const APlayerState* Mine = PlayerOwner ? PlayerOwner->PlayerState.Get() : nullptr;
	for (const ABASPlayerState* P : List)
	{
		const FLinearColor Col = P == Mine ? FLinearColor(1.f, 0.85f, 0.3f) : FLinearColor::White;
		Text(P->GetPlayerName(), X + 24.f * S, Y, Col, 20);
		Text(FString::FromInt(P->Kills), X + 320.f * S, Y, Col, 20);
		Text(FString::FromInt(P->Deaths), X + 420.f * S, Y, Col, 20);
		Y += 40.f * S;
	}
}
