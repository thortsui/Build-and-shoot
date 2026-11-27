#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BASArena.generated.h"

class UInstancedStaticMeshComponent;
class UStaticMeshComponent;
class UStaticMesh;

/** The five map themes. All are 50 x 50 m with the same 8 spawn points; layouts differ. */
enum class EBASMapTheme : uint8
{
	Candy,    // 糖果樂園
	Toy,      // 玩具積木房
	Ice,      // 冰雪王國
	Beach,    // 海灘水上樂園
	Factory,  // 蒸氣齒輪工廠
	Count
};

/** A spot whose walkable height the self-test checks (keeps layout and collision honest). */
struct FBASMapProbe
{
	FString Name;
	float X = 0.f, Y = 0.f, Z = 0.f;
	bool bSlope = false;
};

/** A camera pose for the screenshot tour. */
struct FBASTourShot
{
	FString Name;
	FVector Loc;
	FRotator Rot;
	bool bFly = false;
};

/**
 * The arena, built by code at runtime from props made in Blender (Tools/Art). One theme is picked
 * at random each match (or forced with -BASMap=Candy|Toy|Ice|Beach|Factory).
 *
 * Visual meshes have no collision; gameplay collision is simple hidden boxes/cylinders that match them.
 * Theme layouts live in BASArenaThemes.cpp.
 */
UCLASS()
class BUILDANDSHOOT_API ABASArena : public AActor
{
	GENERATED_BODY()

public:
	ABASArena();

	static constexpr float HalfSize = 2500.f;
	static constexpr int32 NumSpawns = 8;

	/** Spawn point i (ring around the centre, facing inward). Pure math, available before BeginPlay. */
	static FTransform GetSpawnTransform(int32 Index);
	/** Random spawn point, preferring ones with no living player within 3 m. */
	FTransform PickSpawn() const;

	static const TCHAR* ThemeName(EBASMapTheme Theme);
	EBASMapTheme GetTheme() const { return Theme; }

	// ---- for tests / screenshots ----
	int32 GetNumMovers() const { return Movers.Num(); }
	UStaticMeshComponent* GetMoverCollider(int32 Index) const { return Movers.IsValidIndex(Index) ? Movers[Index].Collider : nullptr; }
	const TArray<FBASMapProbe>& GetProbes() const { return Probes; }
	const TArray<FBASTourShot>& GetTour() const { return Tour; }

	virtual void Tick(float DeltaSeconds) override;

protected:
	virtual void BeginPlay() override;

private:
	struct FMover
	{
		UStaticMeshComponent* Collider = nullptr; // hidden box/cylinder; the visual mesh is attached to it
		FVector A, B;          // top-surface centre at each end
		float TravelTime = 1.f;
		float WaitTime = 1.f;
		float Phase = 0.f;     // seconds
		float SpinDegPerSec = 0.f; // > 0: a turntable that spins in place instead of travelling
		float Thick = 40.f;
	};

	struct FSpinner
	{
		USceneComponent* Comp = nullptr;
		float DegPerSec = 0.f;
	};

	/** Look of a theme: light, sky, haze, colour grading, the ground outside the fence. */
	struct FLook
	{
		FRotator Sun = FRotator(-52.f, 35.f, 0.f);
		float SunIntensity = 9.f;
		FLinearColor SunColor = FLinearColor(1.f, 0.95f, 0.88f);
		float SkyIntensity = 2.2f;
		FLinearColor SkyLuminance = FLinearColor(1.7f, 1.8f, 2.1f);
		FLinearColor FogColor = FLinearColor(1.f, 0.85f, 0.94f);
		float FogDensity = 0.012f;
		float Saturation = 1.12f;
		float ExposureBias = 0.4f;
	};

	// ---- building blocks ----
	UInstancedStaticMeshComponent* MakeISM(UStaticMesh* Mesh, UMaterialInterface* Material, bool bCollision, bool bVisible);
	UInstancedStaticMeshComponent* Visual(const TCHAR* MeshName, const FLinearColor& Tint = FLinearColor::White, bool bShadow = true);
	void AddBox(UInstancedStaticMeshComponent* ISM, const FVector& Center, const FVector& Size, const FRotator& Rot = FRotator::ZeroRotator);
	void BlockBox(const FVector& Center, const FVector& Size, const FRotator& Rot = FRotator::ZeroRotator);
	void BlockCylinder(const FVector& BottomCenter, float Radius, float Height);
	void Place(UInstancedStaticMeshComponent* ISM, const FVector& Loc, const FRotator& Rot = FRotator::ZeroRotator, float Scale = 1.f);
	void PlaceScaled(UInstancedStaticMeshComponent* ISM, const FVector& Loc, const FRotator& Rot, const FVector& Scale);
	/** Ramp whose low end is at Low (on the floor) and rises Height over Length along Yaw. */
	void AddRamp(const TCHAR* MeshName, const FVector& Low, float YawDeg, float Length, float Height, float Width);
	void AddMover(const TCHAR* MeshName, const FVector& A, const FVector& B, float TravelTime, float WaitTime, float Phase);
	void AddTurntable(const TCHAR* MeshName, const FVector& BottomCenter, float Radius, float Height, float DegPerSec);
	void AddSpinner(const TCHAR* MeshName, const FVector& Loc, const FRotator& Facing, float Scale, float DegPerSec);
	/** 10 x 10 tiles of 5 m; Colors picks the tint of tile (X, Y); Skip(X, Y) leaves a hole. */
	void BuildFloor(const TCHAR* TileMesh, TFunctionRef<FLinearColor(int32, int32)> Colors, TFunctionRef<bool(int32, int32)> Skip, bool bFloorCollision = true);
	void BuildFence(const TCHAR* FenceMesh);
	void BuildGround(const FLinearColor& Color, float Size = 60000.f, float TopZ = -5.f);
	void BuildClouds(int32 Count, float MinDist, float MaxDist);
	void BuildLighting(const FLook& Look);
	/** Ring of decorations around the arena. */
	void Scatter(const TCHAR* MeshName, int32 Count, float MinDist, float MaxDist, float MinScale, float MaxScale, FRandomStream& R,
		bool bFaceCentre = false, float YawOffset = 0.f, float Z = 0.f);
	FVector MoverLocation(const FMover& M, float Time) const;
	void AddProbe(const TCHAR* Name, float X, float Y, float Z, bool bSlope = false);
	void AddTour(const TCHAR* Name, const FVector& Loc, const FRotator& Rot, bool bFly = false);

	// ---- themes (BASArenaThemes.cpp) ----
	void BuildCandy();
	void BuildToy();
	void BuildIce();
	void BuildBeach();
	void BuildFactory();

	EBASMapTheme Theme = EBASMapTheme::Candy;

	UPROPERTY(Transient)
	TObjectPtr<UInstancedStaticMeshComponent> Blockers;
	UPROPERTY(Transient)
	TObjectPtr<UInstancedStaticMeshComponent> CylBlockers;
	UPROPERTY(Transient)
	TMap<FName, TObjectPtr<UInstancedStaticMeshComponent>> Visuals;

	TArray<FMover> Movers;
	TArray<FSpinner> Spinners;
	TArray<FBASMapProbe> Probes;
	TArray<FBASTourShot> Tour;
};
