#pragma once

#include "CoreMinimal.h"
#include "GameFramework/HUD.h"
#include "BASHUD.generated.h"

UCLASS()
class BUILDANDSHOOT_API ABASHUD : public AHUD
{
	GENERATED_BODY()

public:
	virtual void DrawHUD() override;

private:
	void Text(const FString& S, float X, float Y, const FLinearColor& Color, int32 Size, bool bCenter = false);
	void Rect(float X, float Y, float W, float H, const FLinearColor& Color);
	void Line(float X1, float Y1, float X2, float Y2, const FLinearColor& Color, float Thickness = 2.f);
	void DrawScoreboard();
	void Disc(const FVector2D& C, float R, const FLinearColor& Color);
	void Ring(const FVector2D& C, float R, const FLinearColor& Color, float Thickness);
	void DrawTouchControls(class ABASPlayerController* PC, class ABASCharacter* C);

	float UIScale = 1.f;

	/** Runtime-cached font (Roboto Bold + DroidSansFallback for CJK). Canvas text needs a real UFont in UE 5.8. */
	UPROPERTY(Transient)
	TObjectPtr<class UFont> HudFont;
	class UFont* GetHudFont();
};
