import { useState, useEffect } from "react";
import { Building, Classroom } from "@/utils/types";
import realApi from "@/utils/api";
import { toast } from "sonner";

// Real API adapter (talks to the Express/SQLite backend)
const api = {
  getBuildings: () => realApi.buildings.getAll(),
  createBuilding: (d: Partial<Building>) => realApi.buildings.create(d),
  updateBuilding: (id: string, d: Partial<Building>) => realApi.buildings.update(id, d),
  deleteBuilding: (id: string) => realApi.buildings.delete(id),
  getClassrooms: (buildingId?: string) => realApi.classrooms.getAll(buildingId),
  createClassroom: (d: Partial<Classroom>) => realApi.classrooms.create(d),
  updateClassroom: (id: string, d: Partial<Classroom>) => realApi.classrooms.update(id, d),
  deleteClassroom: (id: string) => realApi.classrooms.delete(id),
};

export function useBuildings() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch all buildings
  const fetchBuildings = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getBuildings();
      setBuildings(data);
      return data;
    } catch (err) {
      setError("Failed to fetch buildings");
      toast.error("Failed to fetch buildings");
      console.error(err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Create a new building
  const createBuilding = async (buildingData: Partial<Building>) => {
    try {
      setLoading(true);
      setError(null);
      const newBuilding = await api.createBuilding(buildingData);
      setBuildings((prev) => [...prev, newBuilding]);
      toast.success("Building created successfully");
      return newBuilding;
    } catch (err: any) {
      setError(err.message || "Failed to create building");
      toast.error(err.message || "Failed to create building");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Update an existing building
  const updateBuilding = async (id: string, buildingData: Partial<Building>) => {
    try {
      setLoading(true);
      setError(null);
      const updatedBuilding = await api.updateBuilding(id, buildingData);
      setBuildings((prev) =>
        prev.map((building) =>
          building.id === id ? updatedBuilding : building
        )
      );
      toast.success("Building updated successfully");
      return updatedBuilding;
    } catch (err) {
      setError("Failed to update building");
      toast.error("Failed to update building");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Delete a building
  const deleteBuilding = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      await api.deleteBuilding(id);
      setBuildings((prev) => prev.filter((building) => building.id !== id));
      toast.success("Building deleted successfully");
    } catch (err: any) {
      setError(err.message || "Failed to delete building");
      toast.error(err.message || "Failed to delete building");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Fetch classrooms, optionally filtered by building
  const fetchClassrooms = async (buildingId?: string) => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getClassrooms(buildingId);
      setClassrooms(data);
      return data;
    } catch (err) {
      setError("Failed to fetch classrooms");
      toast.error("Failed to fetch classrooms");
      console.error(err);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Create a new classroom
  const createClassroom = async (classroomData: Partial<Classroom>) => {
    try {
      setLoading(true);
      setError(null);
      const newClassroom = await api.createClassroom(classroomData);
      setClassrooms((prev) => [...prev, newClassroom]);
      toast.success("Classroom created successfully");
      return newClassroom;
    } catch (err) {
      setError("Failed to create classroom");
      toast.error("Failed to create classroom");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Update an existing classroom
  const updateClassroom = async (id: string, classroomData: Partial<Classroom>) => {
    try {
      setLoading(true);
      setError(null);
      const updatedClassroom = await api.updateClassroom(id, classroomData);
      setClassrooms((prev) =>
        prev.map((classroom) =>
          classroom.id === id ? updatedClassroom : classroom
        )
      );
      toast.success("Classroom updated successfully");
      return updatedClassroom;
    } catch (err) {
      setError("Failed to update classroom");
      toast.error("Failed to update classroom");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Delete a classroom
  const deleteClassroom = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      await api.deleteClassroom(id);
      setClassrooms((prev) => prev.filter((classroom) => classroom.id !== id));
      toast.success("Classroom deleted successfully");
    } catch (err: any) {
      setError(err.message || "Failed to delete classroom");
      toast.error(err.message || "Failed to delete classroom");
      console.error(err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Load buildings on component mount
  useEffect(() => {
    fetchBuildings();
  }, []);

  return {
    buildings,
    classrooms,
    loading,
    error,
    fetchBuildings,
    createBuilding,
    updateBuilding,
    deleteBuilding,
    fetchClassrooms,
    createClassroom,
    updateClassroom,
    deleteClassroom,
  };
}
