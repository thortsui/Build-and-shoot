#include "BASAssets.h"
#include "BuildAndShoot.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"

namespace
{
	template <typename T>
	T* LoadCached(const TCHAR* Path)
	{
		T* Obj = FindObject<T>(nullptr, Path);
		if (!Obj)
		{
			Obj = LoadObject<T>(nullptr, Path);
		}
		return Obj;
	}

	UMaterialInterface* LoadMat(const TCHAR* Path)
	{
		if (UMaterialInterface* M = LoadCached<UMaterialInterface>(Path))
		{
			return M;
		}
		UE_LOG(LogBAS, Warning, TEXT("Material %s missing (run Tools/Setup.bat). Falling back to engine material."), Path);
		return LoadCached<UMaterialInterface>(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
	}

	UMaterialInstanceDynamic* Make(UMaterialInterface* Base, UObject* Outer, const FLinearColor& Color)
	{
		UMaterialInstanceDynamic* MID = UMaterialInstanceDynamic::Create(Base, Outer);
		if (MID)
		{
			MID->SetVectorParameterValue(TEXT("Color"), Color);
		}
		return MID;
	}
}

UStaticMesh* BASAssets::Cube() { return LoadCached<UStaticMesh>(TEXT("/Engine/BasicShapes/Cube.Cube")); }
UStaticMesh* BASAssets::Sphere() { return LoadCached<UStaticMesh>(TEXT("/Engine/BasicShapes/Sphere.Sphere")); }

UStaticMesh* BASAssets::Cylinder() { return LoadCached<UStaticMesh>(TEXT("/Engine/BasicShapes/Cylinder.Cylinder")); }

UStaticMesh* BASAssets::Prop(const TCHAR* Name)
{
	const FString Path = FString::Printf(TEXT("/Game/Props/Meshes/%s.%s"), Name, Name);
	UStaticMesh* M = LoadCached<UStaticMesh>(*Path);
	if (!M)
	{
		UE_LOG(LogBAS, Warning, TEXT("Mesh %s missing (run Tools/ImportArt.bat)."), *Path);
	}
	return M;
}

UMaterialInstanceDynamic* BASAssets::MakeCandy(UObject* Outer, const FLinearColor& Tint)
{
	return Make(LoadMat(TEXT("/Game/Materials/M_Candy.M_Candy")), Outer, Tint);
}

UMaterialInstanceDynamic* BASAssets::MakeSolid(UObject* Outer, const FLinearColor& Color)
{
	return Make(LoadMat(TEXT("/Game/Materials/M_Solid.M_Solid")), Outer, Color);
}

UMaterialInstanceDynamic* BASAssets::MakeUnlit(UObject* Outer, const FLinearColor& Color)
{
	return Make(LoadMat(TEXT("/Game/Materials/M_Unlit.M_Unlit")), Outer, Color);
}

UMaterialInstanceDynamic* BASAssets::MakePreview(UObject* Outer, const FLinearColor& Color, float Opacity)
{
	UMaterialInstanceDynamic* MID = Make(LoadMat(TEXT("/Game/Materials/M_Preview.M_Preview")), Outer, Color);
	if (MID)
	{
		MID->SetScalarParameterValue(TEXT("Opacity"), Opacity);
	}
	return MID;
}
