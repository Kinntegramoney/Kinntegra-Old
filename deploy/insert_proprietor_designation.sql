-- PROPRIETOR-DESIGNATION-2026-02
-- Add Proprietor to Designation master so Solo Proprietor associates can pick it on employee.
-- Idempotent, reversible with DELETE FROM Designation WHERE Code='009'.

IF NOT EXISTS (SELECT 1 FROM Designation WHERE Name = 'Proprietor' OR Code = '009')
BEGIN
    INSERT INTO Designation (Name, Code, GradeLevel, Created, Modified)
    VALUES ('Proprietor', '009', 1, GETDATE(), GETDATE());
END
GO
