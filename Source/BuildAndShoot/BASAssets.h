#pragma once

#include "CoreMinimal.h"

class UStaticMesh;
class UMaterialInterface;
class UMaterialInstanceDynamic;

/** Runtime access to the few assets the game uses (engine shapes + materials made by Tools/setup_assets.py). */
namespace BASAssets
{
	UStaticMesh* Cube();
	UStaticMesh* Sphere();
	UStaticMesh* Cylinder();
	/** Map prop imported by Tools/import_candy.py, e.g. Prop(TEXT("SM_CandyCake")). Null if not imported yet. */
	UStaticMesh* Prop(const TCHAR* Name);

	/** Candy material (vertex colour x "Color" tint, glossy toy look). */
	UMaterialInstanceDynamic* MakeCandy(UObject* Outer, const FLinearColor& Tint = FLinearColor::White);

	/** Opaque lit material with a "Color" parameter. */
	UMaterialInstanceDynamic* MakeSolid(UObject* Outer, const FLinearColor& Color);
	/** Unlit (emissive) material with a "Color" parameter. */
	UMaterialInstanceDynamic* MakeUnlit(UObject* Outer, const FLinearColor& Color);
	/** Translucent unlit material with "Color" and "Opacity" parameters. */
	UMaterialInstanceDynamic* MakePreview(UObject* Outer, const FLinearColor& Color, float Opacity);

	namespace Colors
	{
		inline const FLinearColor Wall(0.80f, 0.90f, 1.00f);
		inline const FLinearColor Body(0.95f, 0.42f, 0.12f);
		inline const FLinearColor Head(1.00f, 0.85f, 0.65f);
		inline const FLinearColor Gun(0.10f, 0.10f, 0.12f);
		inline const FLinearColor FloorA(0.42f, 0.44f, 0.47f);
		inline const FLinearColor FloorB(0.36f, 0.38f, 0.41f);
		inline const FLinearColor Boundary(0.22f, 0.27f, 0.36f);
		inline const FLinearColor Cover(0.78f, 0.68f, 0.50f);
		inline const FLinearColor Tracer(1.00f, 0.85f, 0.40f);
	}
}
